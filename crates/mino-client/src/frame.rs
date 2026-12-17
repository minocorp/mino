use std::io;

use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncWrite, AsyncWriteExt};
use tokio::sync::mpsc;

#[derive(Debug, PartialEq, Eq)]
pub enum Frame {
    Line(Vec<u8>),
    TooLong,
    End,
}

pub async fn read_frame<R>(reader: &mut R, max_bytes: usize) -> io::Result<Frame>
where
    R: AsyncBufRead + Unpin,
{
    let mut line = Vec::new();
    loop {
        let available = reader.fill_buf().await?;
        if available.is_empty() {
            return end_of_stream(&line);
        }
        let newline = available.iter().position(|&byte| byte == b'\n');
        let taken = newline.map_or(available.len(), |index| index + 1);
        if max_bytes < line.len() + taken {
            return Ok(Frame::TooLong);
        }
        line.extend_from_slice(&available[..taken]);
        reader.consume(taken);
        if newline.is_some() {
            line.pop();
            return Ok(Frame::Line(line));
        }
    }
}

pub async fn write_lines<W>(mut writer: W, mut lines: mpsc::Receiver<String>) -> io::Result<()>
where
    W: AsyncWrite + Unpin,
{
    while let Some(mut line) = lines.recv().await {
        line.push('\n');
        writer.write_all(line.as_bytes()).await?;
    }
    writer.shutdown().await
}

fn end_of_stream(partial: &[u8]) -> io::Result<Frame> {
    if partial.is_empty() {
        return Ok(Frame::End);
    }
    Err(io::Error::new(
        io::ErrorKind::UnexpectedEof,
        "connection closed in the middle of a line",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn frames(input: &[u8], max_bytes: usize) -> Vec<Frame> {
        let mut reader = tokio::io::BufReader::with_capacity(4, input);
        let mut frames = Vec::new();
        loop {
            let frame = read_frame(&mut reader, max_bytes).await.unwrap();
            let is_line = matches!(frame, Frame::Line(_));
            frames.push(frame);
            if !is_line {
                return frames;
            }
        }
    }

    #[tokio::test]
    async fn lines_split_across_reads_are_joined() {
        assert_eq!(
            frames(b"{\"a\":1}\n{}\n", 64).await,
            [
                Frame::Line(b"{\"a\":1}".to_vec()),
                Frame::Line(b"{}".to_vec()),
                Frame::End
            ]
        );
    }

    #[tokio::test]
    async fn line_over_the_limit_is_too_long() {
        assert_eq!(frames(b"0123456789\n", 8).await, [Frame::TooLong]);
    }

    #[tokio::test]
    async fn line_at_the_limit_fits() {
        assert_eq!(
            frames(b"0123456\n", 8).await,
            [Frame::Line(b"0123456".to_vec()), Frame::End]
        );
    }

    #[tokio::test]
    async fn partial_line_at_end_is_an_error() {
        let mut reader = tokio::io::BufReader::new(&b"{}"[..]);
        let err = read_frame(&mut reader, 64).await.unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::UnexpectedEof);
    }
}

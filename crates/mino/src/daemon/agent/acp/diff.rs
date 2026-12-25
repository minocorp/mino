use crate::daemon::agent::signed_lines;

const MAX_LCS_CELLS: usize = 250_000;
const CONTEXT_LINES: usize = 2;

pub fn line_diff(old: Option<&str>, new: &str) -> String {
    let Some(old) = old.filter(|text| !text.is_empty()) else {
        return signed_lines(new, '+');
    };
    if new.is_empty() {
        return signed_lines(old, '-');
    }
    let old_lines: Vec<&str> = old.lines().collect();
    let new_lines: Vec<&str> = new.lines().collect();
    let prefix = common_prefix(&old_lines, &new_lines);
    let suffix = common_suffix(&old_lines[prefix..], &new_lines[prefix..]);
    let old_mid = &old_lines[prefix..old_lines.len() - suffix];
    let new_mid = &new_lines[prefix..new_lines.len() - suffix];
    if old_mid.is_empty() && new_mid.is_empty() {
        return String::new();
    }
    let ops = diff_window(old_mid, new_mid);
    render(&old_lines, prefix, suffix, &ops)
}

#[derive(Debug, Clone, Copy)]
enum Op<'a> {
    Same(&'a str),
    Remove(&'a str),
    Add(&'a str),
}

fn common_prefix(left: &[&str], right: &[&str]) -> usize {
    left.iter().zip(right).take_while(|(a, b)| a == b).count()
}

fn common_suffix(left: &[&str], right: &[&str]) -> usize {
    left.iter()
        .rev()
        .zip(right.iter().rev())
        .take_while(|(a, b)| a == b)
        .count()
}

fn diff_window<'a>(old: &[&'a str], new: &[&'a str]) -> Vec<Op<'a>> {
    if old.len().saturating_mul(new.len()) > MAX_LCS_CELLS {
        return old
            .iter()
            .map(|line| Op::Remove(line))
            .chain(new.iter().map(|line| Op::Add(line)))
            .collect();
    }
    let rows = old.len() + 1;
    let cols = new.len() + 1;
    let mut table = vec![0u32; rows * cols];
    for i in (0..old.len()).rev() {
        for j in (0..new.len()).rev() {
            table[i * cols + j] = if old[i] == new[j] {
                table[(i + 1) * cols + (j + 1)] + 1
            } else {
                table[(i + 1) * cols + j].max(table[i * cols + (j + 1)])
            };
        }
    }
    let mut ops = Vec::with_capacity(old.len() + new.len());
    let (mut i, mut j) = (0, 0);
    while i < old.len() && j < new.len() {
        if old[i] == new[j] {
            ops.push(Op::Same(old[i]));
            i += 1;
            j += 1;
        } else if table[(i + 1) * cols + j] >= table[i * cols + (j + 1)] {
            ops.push(Op::Remove(old[i]));
            i += 1;
        } else {
            ops.push(Op::Add(new[j]));
            j += 1;
        }
    }
    ops.extend(old[i..].iter().map(|line| Op::Remove(line)));
    ops.extend(new[j..].iter().map(|line| Op::Add(line)));
    ops
}

fn render(old_lines: &[&str], prefix: usize, suffix: usize, ops: &[Op<'_>]) -> String {
    let mut lines = Vec::new();
    let lead_start = prefix.saturating_sub(CONTEXT_LINES);
    for line in &old_lines[lead_start..prefix] {
        lines.push(format!(" {line}"));
    }
    for op in ops {
        match op {
            Op::Same(line) => lines.push(format!(" {line}")),
            Op::Remove(line) => lines.push(format!("-{line}")),
            Op::Add(line) => lines.push(format!("+{line}")),
        }
    }
    let tail_start = old_lines.len() - suffix;
    let tail_end = (tail_start + CONTEXT_LINES).min(old_lines.len());
    for line in &old_lines[tail_start..tail_end] {
        lines.push(format!(" {line}"));
    }
    lines.join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::daemon::agent::count_lines;

    #[test]
    fn new_file_marks_every_line_added() {
        let diff = line_diff(None, "one\ntwo\n");
        assert_eq!(diff, "+one\n+two");
        assert_eq!(count_lines(&diff, '+'), 2);
        assert_eq!(count_lines(&diff, '-'), 0);
    }

    #[test]
    fn deleted_file_marks_every_line_removed() {
        let diff = line_diff(Some("one\ntwo\n"), "");
        assert_eq!(diff, "-one\n-two");
        assert_eq!(count_lines(&diff, '-'), 2);
    }

    #[test]
    fn single_line_edit_counts_only_the_changed_line() {
        let diff = line_diff(Some("a\nb\nc\nd\ne\n"), "a\nb\nchanged\nd\ne\n");
        assert_eq!(count_lines(&diff, '+'), 1);
        assert_eq!(count_lines(&diff, '-'), 1);
        assert!(diff.contains("-c"));
        assert!(diff.contains("+changed"));
        assert!(diff.contains(" b"));
        assert!(diff.contains(" d"));
    }

    #[test]
    fn identical_text_produces_empty_diff() {
        assert_eq!(line_diff(Some("same\n"), "same\n"), "");
    }
}

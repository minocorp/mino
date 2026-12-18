use std::sync::OnceLock;

use tree_sitter_highlight::{HighlightConfiguration, HighlightEvent, Highlighter};

const MAX_HIGHLIGHT_BYTES: usize = 256 * 1024;

const CAPTURES: &[(&str, Option<SyntaxRole>)] = &[
    ("attribute", Some(SyntaxRole::Constant)),
    ("boolean", Some(SyntaxRole::Constant)),
    ("comment", Some(SyntaxRole::Comment)),
    ("constant", Some(SyntaxRole::Constant)),
    ("constructor", Some(SyntaxRole::Type)),
    ("diff.delta", Some(SyntaxRole::Constant)),
    ("diff.minus", Some(SyntaxRole::Deleted)),
    ("diff.plus", Some(SyntaxRole::Inserted)),
    ("embedded", None),
    ("escape", Some(SyntaxRole::String)),
    ("function", Some(SyntaxRole::Function)),
    ("keyword", Some(SyntaxRole::Keyword)),
    ("label", Some(SyntaxRole::Constant)),
    ("markup.heading", Some(SyntaxRole::Constant)),
    ("markup.link", Some(SyntaxRole::String)),
    ("markup.raw", Some(SyntaxRole::String)),
    ("module", Some(SyntaxRole::Type)),
    ("number", Some(SyntaxRole::Constant)),
    ("operator", None),
    ("property", Some(SyntaxRole::Constant)),
    ("punctuation", None),
    ("string", Some(SyntaxRole::String)),
    ("tag", Some(SyntaxRole::Tag)),
    ("text.literal", Some(SyntaxRole::String)),
    ("text.reference", Some(SyntaxRole::Constant)),
    ("text.title", Some(SyntaxRole::Constant)),
    ("text.uri", Some(SyntaxRole::String)),
    ("type", Some(SyntaxRole::Type)),
    ("variable", None),
    ("variable.builtin", Some(SyntaxRole::Constant)),
];

const LANGUAGE_COUNT: usize = 17;

static CONFIGS: [OnceLock<Option<HighlightConfiguration>>; LANGUAGE_COUNT] =
    [const { OnceLock::new() }; LANGUAGE_COUNT];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, uniffi::Enum)]
pub enum SyntaxRole {
    Keyword,
    String,
    Comment,
    Constant,
    Function,
    Type,
    Tag,
    Inserted,
    Deleted,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct CodeLine {
    pub spans: Vec<CodeSpan>,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash, uniffi::Record)]
pub struct CodeSpan {
    pub text: String,
    pub role: Option<SyntaxRole>,
}

pub fn highlight(language: &str, code: &str) -> Option<Vec<CodeLine>> {
    if code.len() > MAX_HIGHLIGHT_BYTES {
        return None;
    }
    let root = config(Language::named(language)?)?;
    let mut highlighter = Highlighter::new();
    let events = highlighter
        .highlight(root, code.as_bytes(), None, None, |name| {
            Language::named(name).and_then(config)
        })
        .ok()?
        .collect::<Result<Vec<_>, _>>()
        .ok()?;
    Some(lines_from(code, &events))
}

pub fn plain(code: &str) -> Vec<CodeLine> {
    code.split('\n')
        .map(|line| CodeLine {
            spans: if line.is_empty() {
                Vec::new()
            } else {
                vec![CodeSpan {
                    text: line.to_owned(),
                    role: None,
                }]
            },
        })
        .collect()
}

#[derive(Debug, Clone, Copy)]
enum Language {
    Bash,
    Css,
    Diff,
    Go,
    Html,
    JavaScript,
    Json,
    Kotlin,
    Markdown,
    MarkdownInline,
    Python,
    Rust,
    Swift,
    Toml,
    Tsx,
    TypeScript,
    Yaml,
}

impl Language {
    fn named(name: &str) -> Option<Self> {
        let language = match name.to_ascii_lowercase().as_str() {
            "bash" | "sh" | "shell" | "shellscript" | "zsh" => Self::Bash,
            "css" => Self::Css,
            "diff" | "patch" => Self::Diff,
            "go" | "golang" => Self::Go,
            "html" | "htm" => Self::Html,
            "javascript" | "js" | "jsx" | "mjs" | "cjs" | "ecma" => Self::JavaScript,
            "json" | "jsonc" => Self::Json,
            "kotlin" | "kt" | "kts" => Self::Kotlin,
            "markdown" | "md" | "mdx" => Self::Markdown,
            "markdown_inline" => Self::MarkdownInline,
            "python" | "py" => Self::Python,
            "rust" | "rs" => Self::Rust,
            "swift" => Self::Swift,
            "toml" => Self::Toml,
            "tsx" => Self::Tsx,
            "typescript" | "ts" | "mts" | "cts" => Self::TypeScript,
            "yaml" | "yml" => Self::Yaml,
            _ => return None,
        };
        Some(language)
    }

    fn name(self) -> &'static str {
        match self {
            Self::Bash => "bash",
            Self::Css => "css",
            Self::Diff => "diff",
            Self::Go => "go",
            Self::Html => "html",
            Self::JavaScript => "javascript",
            Self::Json => "json",
            Self::Kotlin => "kotlin",
            Self::Markdown => "markdown",
            Self::MarkdownInline => "markdown_inline",
            Self::Python => "python",
            Self::Rust => "rust",
            Self::Swift => "swift",
            Self::Toml => "toml",
            Self::Tsx => "tsx",
            Self::TypeScript => "typescript",
            Self::Yaml => "yaml",
        }
    }
}

fn config(language: Language) -> Option<&'static HighlightConfiguration> {
    CONFIGS[language as usize]
        .get_or_init(|| build(language))
        .as_ref()
}

fn build(language: Language) -> Option<HighlightConfiguration> {
    let grammar = grammar(language);
    let mut config = HighlightConfiguration::new(
        grammar.language,
        language.name(),
        &grammar.highlights,
        grammar.injections,
        grammar.locals,
    )
    .ok()?;
    let names: Vec<&str> = CAPTURES.iter().map(|(name, _)| *name).collect();
    config.configure(&names);
    Some(config)
}

struct Grammar {
    language: tree_sitter::Language,
    highlights: String,
    injections: &'static str,
    locals: &'static str,
}

fn grammar(language: Language) -> Grammar {
    let javascript = tree_sitter_javascript::HIGHLIGHT_QUERY;
    let jsx = tree_sitter_javascript::JSX_HIGHLIGHT_QUERY;
    let typescript = tree_sitter_typescript::HIGHLIGHTS_QUERY;
    match language {
        Language::Bash => simple(
            tree_sitter_bash::LANGUAGE.into(),
            tree_sitter_bash::HIGHLIGHT_QUERY,
        ),
        Language::Css => simple(
            tree_sitter_css::LANGUAGE.into(),
            tree_sitter_css::HIGHLIGHTS_QUERY,
        ),
        Language::Diff => simple(
            tree_sitter_diff::LANGUAGE.into(),
            include_str!("../queries/diff-highlights.scm"),
        ),
        Language::Go => simple(
            tree_sitter_go::LANGUAGE.into(),
            tree_sitter_go::HIGHLIGHTS_QUERY,
        ),
        Language::Html => Grammar {
            language: tree_sitter_html::LANGUAGE.into(),
            highlights: tree_sitter_html::HIGHLIGHTS_QUERY.to_owned(),
            injections: tree_sitter_html::INJECTIONS_QUERY,
            locals: "",
        },
        Language::JavaScript => Grammar {
            language: tree_sitter_javascript::LANGUAGE.into(),
            highlights: [javascript, jsx].join("\n"),
            injections: tree_sitter_javascript::INJECTIONS_QUERY,
            locals: tree_sitter_javascript::LOCALS_QUERY,
        },
        Language::Json => simple(
            tree_sitter_json::LANGUAGE.into(),
            tree_sitter_json::HIGHLIGHTS_QUERY,
        ),
        Language::Kotlin => simple(
            tree_sitter_kotlin_ng::LANGUAGE.into(),
            include_str!("../queries/kotlin-highlights.scm"),
        ),
        Language::Markdown => Grammar {
            language: tree_sitter_md::LANGUAGE.into(),
            highlights: tree_sitter_md::HIGHLIGHT_QUERY_BLOCK.to_owned(),
            injections: tree_sitter_md::INJECTION_QUERY_BLOCK,
            locals: "",
        },
        Language::MarkdownInline => Grammar {
            language: tree_sitter_md::INLINE_LANGUAGE.into(),
            highlights: tree_sitter_md::HIGHLIGHT_QUERY_INLINE.to_owned(),
            injections: tree_sitter_md::INJECTION_QUERY_INLINE,
            locals: "",
        },
        Language::Python => simple(
            tree_sitter_python::LANGUAGE.into(),
            tree_sitter_python::HIGHLIGHTS_QUERY,
        ),
        Language::Rust => Grammar {
            language: tree_sitter_rust::LANGUAGE.into(),
            highlights: tree_sitter_rust::HIGHLIGHTS_QUERY.to_owned(),
            injections: tree_sitter_rust::INJECTIONS_QUERY,
            locals: "",
        },
        Language::Swift => Grammar {
            language: tree_sitter_swift::LANGUAGE.into(),
            highlights: tree_sitter_swift::HIGHLIGHTS_QUERY.to_owned(),
            injections: tree_sitter_swift::INJECTIONS_QUERY,
            locals: tree_sitter_swift::LOCALS_QUERY,
        },
        Language::Toml => simple(
            tree_sitter_toml_ng::LANGUAGE.into(),
            tree_sitter_toml_ng::HIGHLIGHTS_QUERY,
        ),
        Language::Tsx => Grammar {
            language: tree_sitter_typescript::LANGUAGE_TSX.into(),
            highlights: [javascript, jsx, typescript].join("\n"),
            injections: "",
            locals: tree_sitter_typescript::LOCALS_QUERY,
        },
        Language::TypeScript => Grammar {
            language: tree_sitter_typescript::LANGUAGE_TYPESCRIPT.into(),
            highlights: [javascript, typescript].join("\n"),
            injections: "",
            locals: tree_sitter_typescript::LOCALS_QUERY,
        },
        Language::Yaml => simple(
            tree_sitter_yaml::LANGUAGE.into(),
            tree_sitter_yaml::HIGHLIGHTS_QUERY,
        ),
    }
}

fn simple(language: tree_sitter::Language, highlights: &str) -> Grammar {
    Grammar {
        language,
        highlights: highlights.to_owned(),
        injections: "",
        locals: "",
    }
}

fn lines_from(code: &str, events: &[HighlightEvent]) -> Vec<CodeLine> {
    let mut lines = vec![CodeLine { spans: Vec::new() }];
    let mut roles: Vec<Option<SyntaxRole>> = Vec::new();
    for event in events {
        match event {
            HighlightEvent::HighlightStart(highlight) => {
                roles.push(CAPTURES.get(highlight.0).and_then(|(_, role)| *role));
            }
            HighlightEvent::HighlightEnd => {
                roles.pop();
            }
            HighlightEvent::Source { start, end } => {
                let role = roles.last().copied().flatten();
                push_source(&mut lines, &code[*start..*end], role);
            }
        }
    }
    lines
}

fn push_source(lines: &mut Vec<CodeLine>, source: &str, role: Option<SyntaxRole>) {
    for (index, piece) in source.split('\n').enumerate() {
        if index > 0 {
            lines.push(CodeLine { spans: Vec::new() });
        }
        if piece.is_empty() {
            continue;
        }
        let spans = &mut lines.last_mut().expect("lines starts with one line").spans;
        match spans.last_mut() {
            Some(last) if last.role == role => last.text.push_str(piece),
            _ => spans.push(CodeSpan {
                text: piece.to_owned(),
                role,
            }),
        }
    }
}

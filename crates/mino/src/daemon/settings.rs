use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tailscale: Option<Serving>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Serving {
    pub owners: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_fields_are_ignored() {
        let text = r#"{"tailscale":{"owners":["a@b"]},"later":1}"#;
        let settings: Settings = serde_json::from_str(text).unwrap();
        assert_eq!(settings.tailscale.unwrap().owners, ["a@b"]);
    }
}

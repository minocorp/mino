use std::collections::BTreeMap;
use std::fmt::Write;
use std::{env, fs};

use ts_rs::{Config, TS, TypeVisitor};

use crate::{
    AgentsList, DaemonStatus, DaemonStop, Event, FilesSearch, FoldersCreate, FoldersList,
    HostsList, Initialize, Method, ModelChoice, Ping, ProjectsAdd, ProjectsBranches, REVISION,
    SessionsAnswer, SessionsChanges, SessionsDelete, SessionsHistory, SessionsRead, SessionsRename,
    SessionsSend, SessionsStart, SessionsStep, SessionsStop, SessionsUncommitted, SessionsUndo,
    SettingsUpdate, Subscribe, TailscaleDisable, TailscaleEnable, TerminalEvent, TerminalsClose,
    TerminalsList, TerminalsOpen, TerminalsResize, TerminalsWrite, TranscriptEvent, Unsubscribe,
    UploadsAdd, UploadsRead,
};

const GENERATED: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../packages/client/src/protocol/generated.ts"
);

#[derive(Debug, Default)]
struct Protocol {
    types: BTreeMap<String, String>,
    methods: BTreeMap<&'static str, String>,
}

impl Protocol {
    fn method<M>(mut self) -> Self
    where
        M: Method<Params: TS + 'static, Output: TS + 'static>,
    {
        let config = config();
        let params = M::Params::name(&config);
        let output = M::Output::name(&config);
        self.methods.insert(
            M::NAME,
            format!("{{ params: {params}, output: {output}, }}"),
        );
        self.with::<M::Params>().with::<M::Output>()
    }

    fn with<T: TS + 'static>(mut self) -> Self {
        self.visit::<T>();
        self
    }

    fn render(&self) -> String {
        let mut text = format!("export const REVISION = {REVISION};\n");
        for declaration in self.types.values() {
            write!(text, "\nexport {declaration}\n").unwrap();
        }
        text.push_str("\nexport type Methods = {\n");
        for (name, signature) in &self.methods {
            writeln!(text, "  \"{name}\": {signature},").unwrap();
        }
        text.push_str("};\n");
        text
    }
}

impl TypeVisitor for Protocol {
    fn visit<T: TS + 'static + ?Sized>(&mut self) {
        if T::output_path().is_none() {
            T::visit_generics(self);
            return;
        }
        let config = config();
        let name = T::ident(&config);
        if self.types.contains_key(&name) {
            return;
        }
        self.types.insert(name, T::decl(&config));
        T::visit_dependencies(self);
    }
}

fn config() -> Config {
    Config::new().with_large_int("number")
}

#[test]
fn typescript_types_match_the_protocol() {
    let generated = Protocol::default()
        .method::<Initialize>()
        .method::<Ping>()
        .method::<Subscribe>()
        .method::<Unsubscribe>()
        .method::<DaemonStatus>()
        .method::<DaemonStop>()
        .method::<HostsList>()
        .method::<TailscaleEnable>()
        .method::<TailscaleDisable>()
        .method::<AgentsList>()
        .method::<ProjectsAdd>()
        .method::<ProjectsBranches>()
        .method::<FoldersList>()
        .method::<FoldersCreate>()
        .method::<FilesSearch>()
        .method::<SessionsStart>()
        .method::<SessionsSend>()
        .method::<SessionsAnswer>()
        .method::<SessionsStop>()
        .method::<SessionsUndo>()
        .method::<SessionsRead>()
        .method::<SessionsRename>()
        .method::<SessionsDelete>()
        .method::<SessionsStep>()
        .method::<SessionsChanges>()
        .method::<SessionsUncommitted>()
        .method::<SessionsHistory>()
        .method::<SettingsUpdate>()
        .method::<UploadsAdd>()
        .method::<UploadsRead>()
        .method::<TerminalsOpen>()
        .method::<TerminalsList>()
        .method::<TerminalsWrite>()
        .method::<TerminalsResize>()
        .method::<TerminalsClose>()
        .with::<Event>()
        .with::<TranscriptEvent>()
        .with::<TerminalEvent>()
        .with::<ModelChoice>()
        .render();

    if env::var_os("UPDATE_TYPES").is_some() {
        fs::write(GENERATED, &generated).unwrap();
    }
    let saved = fs::read_to_string(GENERATED).unwrap();
    assert!(
        saved == generated,
        "the protocol changed, run `mise run types`"
    );
}

uniffi::setup_scaffolding!();

#[uniffi::export]
pub fn protocol_revision() -> u32 {
    mino_proto::REVISION
}

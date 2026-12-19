import DesignSystem
import MinoCore
import OSLog
import SwiftUI

struct DaemonField: View {
    @Environment(AppModel.self) private var app
    @State private var isBusy = false
    @State private var isConfirming = false
    @State private var failure: String?

    var body: some View {
        let daemon = app.machine.daemon
        let working = Int(app.local?.working ?? 0)
        SettingField(title: .settingsDaemon, detail: describe(daemon), failure: failure) {
            Button {
                press(daemon: daemon, working: working)
            } label: {
                HStack(spacing: Space.small) {
                    if isBusy || app.isStartingLocal {
                        Spinner()
                    }
                    Text(daemon == nil ? .offlineStart : .settingsRestart)
                }
            }
            .buttonStyle(.mino(.outline))
            .disabled(isBusy || app.isStartingLocal)
        }
        .alert(Text(.restartTitle), isPresented: $isConfirming) {
            Button(.cancel, role: .cancel) {}
            Button(.settingsRestart, role: .destructive) { run(restart: true) }
        } message: {
            Text(.restartWorking(working))
        }
    }

    private func describe(_ daemon: Daemon?) -> String {
        guard let daemon else { return String(localized: .daemonStopped) }
        return String(
            localized: daemon.isIsolated
                ? .daemonIsolated(daemon.version) : .daemonRunning(daemon.version)
        )
    }

    private func press(daemon: Daemon?, working: Int) {
        if daemon == nil {
            run(restart: false)
        } else if working > 0 {
            isConfirming = true
        } else {
            run(restart: true)
        }
    }

    private func run(restart: Bool) {
        isBusy = true
        failure = nil
        Task {
            do throws(CoreError) {
                if restart {
                    try await app.restartLocal()
                } else {
                    await app.startLocal()
                    if let error = app.startFailure {
                        throw error
                    }
                }
            } catch {
                failure = error.message
            }
            isBusy = false
        }
    }
}

struct RemoteAccessField: View {
    @Environment(AppModel.self) private var app
    @State private var isChanging = false
    @State private var failure: String?

    var body: some View {
        let tailnet = app.machine.daemon?.tailnet
        SettingField(
            title: .settingsRemote,
            detail: String(localized: .settingsRemoteDetail),
            failure: failure ?? tailnet?.error,
        ) {
            Toggle(isOn: Binding(get: { tailnet.map { $0.state != .off } ?? false }, set: change)) {
                Text(.settingsRemote)
            }
            .toggleStyle(.switch)
            .labelsHidden()
            .disabled(tailnet == nil || isChanging)
        }
    }

    private func change(_ isWanted: Bool) {
        guard let store = app.store else { return }
        isChanging = true
        failure = nil
        Task {
            let machine = store.machine(on: ComputerID(rawValue: Place.localHost))
            do throws(CoreError) {
                if isWanted {
                    _ = try await machine.enableTailnet()
                } else {
                    _ = try await machine.disableTailnet()
                }
            } catch {
                failure = error.message
            }
            isChanging = false
        }
    }
}

struct MachineSwitches: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        let settings = app.machine.settings
        let isIsolated = app.machine.daemon?.isIsolated ?? false
        SettingSwitch(
            title: .settingsKeepAwake,
            detail: String(localized: .settingsKeepAwakeDetail),
            isOn: settings?.keepAwake ?? false,
            isAvailable: settings != nil,
        ) { isOn in
            SettingsChange(keepAwake: isOn, startAtLogin: nil)
        }
        SettingSwitch(
            title: .settingsLogin,
            detail: String(localized: isIsolated ? .settingsIsolated : .settingsLoginDetail),
            isOn: settings?.startAtLogin ?? false,
            isAvailable: settings != nil && !isIsolated,
        ) { isOn in
            SettingsChange(keepAwake: nil, startAtLogin: isOn)
        }
    }
}

private struct SettingSwitch: View {
    let title: LocalizedStringResource
    let detail: String
    let isOn: Bool
    let isAvailable: Bool
    let change: (Bool) -> SettingsChange
    @Environment(AppModel.self) private var app
    @State private var isChanging = false
    @State private var failure: String?

    var body: some View {
        SettingField(title: title, detail: detail, failure: failure) {
            Toggle(isOn: Binding(get: { isOn }, set: update)) {
                Text(title)
            }
            .toggleStyle(.switch)
            .labelsHidden()
            .disabled(!isAvailable || isChanging)
        }
    }

    private func update(_ wanted: Bool) {
        guard let store = app.store else { return }
        isChanging = true
        failure = nil
        Task {
            do throws(CoreError) {
                _ = try await store.machine(on: ComputerID(rawValue: Place.localHost))
                    .update(change(wanted))
            } catch {
                failure = error.message
            }
            isChanging = false
        }
    }
}

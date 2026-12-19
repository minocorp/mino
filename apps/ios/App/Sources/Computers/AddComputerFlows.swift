import DesignSystem
import MinoCore
import SwiftUI

struct AddComputerFlows: ViewModifier {
    @Bindable var model: AddComputerModel
    let store: HomeStore?

    func body(content: Content) -> some View {
        content
            .alert(Text(.computersAddressTitle), isPresented: $model.isEnteringAddress) {
                TextField(text: $model.address) {
                    Text(.computersAddressPlaceholder)
                }
                .keyboardType(.numbersAndPunctuation)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .accessibilityIdentifier(AccessibilityID.computersAddressField)
                Button(.computersAddressAdd) {
                    Task {
                        await model.add(model.address, store: store)
                    }
                }
                .accessibilityIdentifier(AccessibilityID.computersAddressConfirm)
                Button(role: .cancel) {}
            } message: {
                Text(.computersAddressMessage)
            }
            .sheet(isPresented: $model.isScanning) {
                QRScannerView { payload in
                    model.isScanning = false
                    Task {
                        await model.add(ScannedCode.address(in: payload), store: store)
                    }
                }
                .ignoresSafeArea()
            }
            .alert(isPresented: hasFailure, error: model.failure.map(FailureAlert.init)) {}
            .overlay {
                if model.isAdding {
                    ProgressView()
                        .padding(Space.large)
                        .glassEffect(.regular, in: .rect(cornerRadius: Radius.extraLarge))
                }
            }
    }

    private var hasFailure: Binding<Bool> {
        Binding {
            model.failure != nil
        } set: { isShown in
            if !isShown {
                model.failure = nil
            }
        }
    }
}

extension View {
    func addComputerFlows(_ model: AddComputerModel, store: HomeStore?) -> some View {
        modifier(AddComputerFlows(model: model, store: store))
    }
}

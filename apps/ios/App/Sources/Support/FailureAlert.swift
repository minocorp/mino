import MinoCore
import SwiftUI

struct FailureAlert: LocalizedError {
    let failure: CoreError

    var errorDescription: String? {
        failure.message
    }
}

extension View {
    func failureAlert(_ failure: Binding<CoreError?>) -> some View {
        let isShown = Binding {
            failure.wrappedValue != nil
        } set: { isShown in
            if !isShown {
                failure.wrappedValue = nil
            }
        }
        return alert(
            isPresented: isShown,
            error: failure.wrappedValue.map(FailureAlert.init),
        ) {}
    }
}

import XCTest

final class LaunchTests: XCTestCase {
    @MainActor
    func testOfflinePracticeAndRotation() {
        continueAfterFailure = false
        let device = XCUIDevice.shared
        defer { device.orientation = .portrait }
        let app = XCUIApplication()
        app.launchArguments.append("-TraceSOLE")
        app.launch()
        device.orientation = .portrait

        let webView = app.webViews.firstMatch
        XCTAssertTrue(webView.waitForExistence(timeout: 60), app.debugDescription)
        let rotate = webView.staticTexts.matching(
            NSPredicate(format: "label CONTAINS[c] %@", "Hold your device sideways")
        ).firstMatch
        XCTAssertTrue(rotate.waitForExistence(timeout: 60), app.debugDescription)

        device.orientation = .landscapeLeft
        let practice = webView.buttons.matching(
            NSPredicate(format: "label CONTAINS[c] %@", "Free skate or try a guide")
        ).firstMatch
        XCTAssertTrue(practice.waitForExistence(timeout: 45), app.debugDescription)
        let changeMode = webView.descendants(matching: .any).matching(
            NSPredicate(format: "label BEGINSWITH[c] %@", "Change mode, currently Practice")
        ).firstMatch
        let freeSkate = webView.descendants(matching: .any).matching(
            NSPredicate(format: "label ==[c] %@", "Free skate")
        ).firstMatch

        // Target the center of the mode card after WebKit's rotation layout.
        practice.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
        XCTAssertTrue(practice.waitForNonExistence(timeout: 90), app.debugDescription)
        XCTAssertTrue(changeMode.waitForExistence(timeout: 30), app.debugDescription)
        XCTAssertTrue(freeSkate.waitForExistence(timeout: 15), app.debugDescription)

        device.orientation = .portrait
        XCTAssertTrue(rotate.waitForExistence(timeout: 30), app.debugDescription)
        device.orientation = .landscapeRight
        XCTAssertTrue(changeMode.waitForExistence(timeout: 30), app.debugDescription)
        changeMode.tap()
        XCTAssertTrue(practice.waitForExistence(timeout: 30), app.debugDescription)
    }
}

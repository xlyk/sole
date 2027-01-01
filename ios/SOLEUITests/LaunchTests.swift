import XCTest

final class LaunchTests: XCTestCase {
    @MainActor
    func testOfflinePracticeAndRotation() {
        continueAfterFailure = false
        let device = XCUIDevice.shared
        defer { device.orientation = .portrait }
        let app = XCUIApplication()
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
            NSPredicate(format: "label CONTAINS[c] %@", "Practice")
        ).firstMatch
        XCTAssertTrue(practice.waitForExistence(timeout: 45), app.debugDescription)
        practice.tap()
        let changeMode = webView.buttons["Change mode"]
        XCTAssertTrue(changeMode.waitForExistence(timeout: 90), app.debugDescription)
        XCTAssertTrue(webView.buttons["Free skate"].waitForExistence(timeout: 15), app.debugDescription)

        device.orientation = .portrait
        XCTAssertTrue(rotate.waitForExistence(timeout: 15), app.debugDescription)
        device.orientation = .landscapeRight
        XCTAssertTrue(changeMode.waitForExistence(timeout: 15), app.debugDescription)
        changeMode.tap()
        XCTAssertTrue(practice.waitForExistence(timeout: 15), app.debugDescription)
    }
}

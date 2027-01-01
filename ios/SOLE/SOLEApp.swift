import SwiftUI
import WebKit
import CoreHaptics

@main
struct SOLEApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
        }
    }
}

private struct GameView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameController { GameController() }
    func updateUIViewController(_ controller: GameController, context: Context) {}
}

private final class GameController: UIViewController, WKNavigationDelegate, WKDownloadDelegate {
    private var game: WKWebView!
    private let page = Bundle.main.url(forResource: "SOLE", withExtension: "html")
    private var photos: [ObjectIdentifier: URL] = [:]

    override func loadView() {
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-TraceSOLE") {
            LaunchTrace.install(on: configuration.userContentController)
        }
        #endif
        if CHHapticEngine.capabilitiesForHardware().supportsHaptics {
            let content = configuration.userContentController
            content.add(LandingFeedback(), name: "landing")
            content.addUserScript(WKUserScript(source: """
                navigator.vibrate = () => {
                    window.webkit.messageHandlers.landing.postMessage(null);
                    return true;
                };
                """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }

        game = WKWebView(frame: .zero, configuration: configuration)
        game.navigationDelegate = self
        game.isOpaque = false
        game.backgroundColor = UIColor(named: "Ink")
        game.allowsLinkPreview = false
        game.isMultipleTouchEnabled = true
        // SOLE positions its controls with CSS safe-area insets. The board
        // needs both touches without a scroll view stealing pinch gestures.
        game.scrollView.contentInsetAdjustmentBehavior = .never
        game.scrollView.isScrollEnabled = false
        game.scrollView.delaysContentTouches = false
        game.scrollView.canCancelContentTouches = false
        game.scrollView.pinchGestureRecognizer?.isEnabled = false
        view = game
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        loadGame()
    }

    private func loadGame() {
        guard let page else {
            showError("The game is missing from this installation.")
            return
        }
        game.loadFileURL(page, allowingReadAccessTo: page)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loadGame()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        if action.shouldPerformDownload && url?.scheme == "blob" {
            decisionHandler(.download)
        } else if let page, url?.standardizedFileURL == page.standardizedFileURL {
            decisionHandler(.allow)
        } else {
            decisionHandler(.cancel)
        }
    }

    // The game's Save 4K photo action creates a local PNG blob.
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction,
                 didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        guard response.mimeType == "image/png" else {
            completionHandler(nil)
            return
        }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("SOLE-\(UUID()).png")
        photos[ObjectIdentifier(download)] = url
        completionHandler(url)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = photos.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: url)
        }
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        present(sheet, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        if let url = photos.removeValue(forKey: ObjectIdentifier(download)) {
            try? FileManager.default.removeItem(at: url)
        }
        showError("Couldn’t save this skate photo. Try again.")
    }

    private func showError(_ message: String) {
        let alert = UIAlertController(title: "SOLE", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        present(alert, animated: true)
    }
}

private final class LandingFeedback: NSObject, WKScriptMessageHandler {
    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    }
}

#if DEBUG
// Report the offline menu's event sequence when diagnosing a UI test.
private final class LaunchTrace: NSObject, WKScriptMessageHandler {
    @MainActor static func install(on content: WKUserContentController) {
        content.add(LaunchTrace(), name: "launchTrace")
        content.addUserScript(WKUserScript(source: """
            (() => {
              const send = value => window.webkit.messageHandlers.launchTrace.postMessage(value);
              const menu = () => document.getElementById('modeMenu');
              const state = () => [
                'menu=' + !menu()?.hidden, 'gate=' + document.documentElement.dataset.gate,
                'loading=' + !document.getElementById('load')?.hidden,
                'mode=' + document.getElementById('changeMode')?.getAttribute('aria-label')
              ].join(' ');
              window.addEventListener('error', e => send('error ' + e.message));
              window.addEventListener('unhandledrejection', e => send('rejection ' + e.reason));
              // The game catches initialization errors and disables the cards.
              // Surface the original exception, including failed GPU contexts.
              const report = console.error.bind(console);
              console.error = (...args) => {
                report(...args);
                send('error ' + args.map(String).join(' ').slice(0, 400));
              };
              for (const event of ['webglcontextcreationerror', 'webglcontextlost', 'webglcontextrestored']) {
                window.addEventListener(event, e => send(event + ' ' + (e.statusMessage || '')), true);
              }
              window.addEventListener('DOMContentLoaded', () => {
                send('DOM ready ' + state());
                new MutationObserver(() => send('menu changed ' + state()))
                  .observe(menu(), { attributeFilter: ['hidden'] });
                new MutationObserver(() => send('loading changed ' + state()))
                  .observe(document.getElementById('load'), { attributeFilter: ['hidden'] });
              });
              for (const name of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'click']) {
                window.addEventListener(name, e => {
                  const button = e.target.closest('button')?.id || e.target.tagName;
                  send(name + ' ' + button + ' at ' + Math.round(e.timeStamp) + 'ms ' + state());
                  if (name === 'pointerdown') setTimeout(() => send('after tap ' + state()), 2000);
                }, { capture: true, passive: true });
              }
            })();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        if let text = message.body as? String { NSLog("SOLETrace %@", text) }
    }
}
#endif

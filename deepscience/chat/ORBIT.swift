import AppKit
import WebKit
import FoundationModels
import UniformTypeIdentifiers

@MainActor
final class Chat: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    private var window: NSWindow!
    private var browser: WKWebView!
    private var active: Task<Void, Never>?
    private var root: URL!

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let file = Bundle.main.url(forResource: "ORBIT", withExtension: "html") else {
            NSApp.terminate(nil)
            return
        }
        root = file
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "orbit")
        browser = WKWebView(frame: .zero, configuration: config)
        browser.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:1060,height:760),
                         styleMask:[.titled,.closable,.miniaturizable,.resizable],
                         backing:.buffered, defer:false)
        window.minSize = NSSize(width:390,height:480)
        window.title = "ORBIT · EXENOS DeepScience"
        window.contentView = browser
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("ORBITChat")
        let menu=NSMenu()
        let app=NSMenu()
        app.addItem(withTitle:"Quit ORBIT",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let appItem=NSMenuItem()
        menu.addItem(appItem)
        appItem.submenu=app
        let edit=NSMenu(title:"Edit")
        for (name,key) in [("Undo","z"),("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            let action=name=="Select All" ? "selectAll:" : name.lowercased()+":"
            edit.addItem(withTitle:name,action:Selector(action),keyEquivalent:key)
        }
        let editItem=NSMenuItem()
        menu.addItem(editItem)
        editItem.submenu=edit
        NSApp.mainMenu=menu
        browser.loadFileURL(file,allowingReadAccessTo:file)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool { true }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,
                 decisionHandler:@escaping @MainActor (WKNavigationActionPolicy)->Void){
        decisionHandler(action.request.url?.standardizedFileURL == root.standardizedFileURL ? .allow : .cancel)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView === browser,
              let data=message.body as? [String:Any], let kind=data["kind"] as? String else{return}
        switch kind {
        case "ready":
            browser.evaluateJavaScript("window.orbitReady("+String(SystemLanguageModel.default.isAvailable)+")")
        case "ask":
            guard let id=data["id"] as? Int, let prompt=data["prompt"] as? String, prompt.count<7500,
                  let instructions=data["instruction"] as? String else{return}
            active?.cancel()
            active=Task { [weak self] in
                let session=LanguageModelSession(instructions:instructions)
                let text=(try? await session.respond(to:prompt,options:GenerationOptions(maximumResponseTokens:450)))?.content ?? ""
                if Task.isCancelled {return}
                self?.browser.callAsyncJavaScript("window.orbitReply(id, text)",arguments:["id":id,"text":text],in:nil,in:.page,completionHandler:nil)
            }
        case "stop": active?.cancel()
        case "copy":
            if let text=data["text"] as? String {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(text,forType:.string)
            }
        case "export":
            guard let text=data["text"] as? String else{return}
            let panel=NSSavePanel()
            panel.nameFieldStringValue="ORBIT-conversation.txt"
            panel.allowedContentTypes=[.plainText]
            panel.beginSheetModal(for:window){ response in
                guard response == .OK, let url=panel.url else{return}
                do {try text.write(to:url,atomically:true,encoding:.utf8)}
                catch {NSAlert(error:error).runModal()}
            }
        default: break
        }
    }
}
@main struct Main {
@MainActor static func main(){
let app=NSApplication.shared
let delegate=Chat()
app.setActivationPolicy(.regular)
app.delegate=delegate
withExtendedLifetime(delegate){app.run()}
}
}

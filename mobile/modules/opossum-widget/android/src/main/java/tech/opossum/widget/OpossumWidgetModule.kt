package tech.opossum.widget

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app's side of the widgets: hand over or clear the session, ask for a refresh. */
class OpossumWidgetModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OpossumWidget")

    AsyncFunction("setSession") { token: String, apiUrl: String, lang: String ->
      val context = appContext.reactContext ?: return@AsyncFunction
      WidgetStore.setSession(context, WidgetStore.Session(token, apiUrl.trimEnd('/'), lang))
      WidgetRefreshWorker.enqueue(context)
    }

    AsyncFunction("clearSession") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      WidgetRefreshWorker.cancel(context)
      WidgetStore.setSession(context, null)
      WidgetRenderer.updateAll(context)
      null
    }

    AsyncFunction("refresh") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      WidgetRefreshWorker.enqueue(context)
      null
    }
  }
}

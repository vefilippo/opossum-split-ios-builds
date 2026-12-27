package tech.opossum.widget

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context

/** 2 x 2: the total and "Aggiungi". */
class SmallWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    WidgetRenderer.updateAll(context)
    WidgetRefreshWorker.enqueueFromSystem(context)
  }
}

/** 4 x 2: the total, "Aggiungi spesa" and the three biggest balances. */
class LargeWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    WidgetRenderer.updateAll(context)
    WidgetRefreshWorker.enqueueFromSystem(context)
  }
}

package com.notadasi

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.Calendar

/**
 * Ponte nativa Android para agendamento diário de notificações e disparo imediato
 * conforme as preferências configuradas pelo usuário em Ajustes.
 */
class NotaNotificacoesModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "NotaNotificacoes"

  @ReactMethod
  fun agendarResumoDiario(
      ativas: Boolean,
      hora: Int,
      minuto: Int,
      tipo: String,
      notificarCiencia: Boolean,
      notificarObservacao: Boolean,
      promise: Promise,
  ) {
    try {
      val context = reactApplicationContext
      val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
      val cancelarIntent = criarIntentAlarme(context, hora, minuto, tipo, notificarCiencia, notificarObservacao)
      val cancelarPending =
          PendingIntent.getBroadcast(
              context,
              REQUEST_CODE_RESUMO,
              cancelarIntent,
              PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
          )
      alarmManager?.cancel(cancelarPending)

      if (!ativas || (!notificarCiencia && !notificarObservacao) || alarmManager == null) {
        promise.resolve(false)
        return
      }

      val horaSegura = hora.coerceIn(0, 23)
      val minutoSeguro = minuto.coerceIn(0, 59)
      val proximoDisparo =
          Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, horaSegura)
            set(Calendar.MINUTE, minutoSeguro)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) {
              add(Calendar.DAY_OF_YEAR, 1)
            }
          }

      alarmManager.setAndAllowWhileIdle(
          AlarmManager.RTC_WAKEUP,
          proximoDisparo.timeInMillis,
          cancelarPending,
      )
      promise.resolve(true)
    } catch (erro: Throwable) {
      promise.reject("ERRO_AGENDAR_NOTIFICACAO", erro)
    }
  }

  @ReactMethod
  fun dispararNotificacao(titulo: String, corpo: String, tipo: String, promise: Promise) {
    try {
      NotaNotificacoesReceiver.exibirNotificacao(reactApplicationContext, titulo, corpo, tipo)
      promise.resolve(true)
    } catch (erro: Throwable) {
      promise.reject("ERRO_DISPARAR_NOTIFICACAO", erro)
    }
  }

  companion object {
    private const val REQUEST_CODE_RESUMO = 4102

    fun montarTextoResumo(notificarCiencia: Boolean, notificarObservacao: Boolean): String {
      val categorias = mutableListOf<String>()
      if (notificarCiencia) categorias.add("ciência")
      if (notificarObservacao) categorias.add("observação")
      val lista = if (categorias.isNotEmpty()) categorias.joinToString(" e ") else "acompanhamento"
      return "Confira as atualizações de $lista do SIG Geo 360 registradas no NotaDASI."
    }

    fun criarIntentAlarme(
        context: Context,
        hora: Int,
        minuto: Int,
        tipo: String,
        notificarCiencia: Boolean,
        notificarObservacao: Boolean,
    ): Intent {
      val titulo = "NotaDASI · Aviso Diário"
      val corpo = montarTextoResumo(notificarCiencia, notificarObservacao)
      return Intent(context, NotaNotificacoesReceiver::class.java).apply {
        putExtra(NotaNotificacoesReceiver.EXTRA_TITULO, titulo)
        putExtra(NotaNotificacoesReceiver.EXTRA_CORPO, corpo)
        putExtra(NotaNotificacoesReceiver.EXTRA_TIPO, tipo)
        putExtra(NotaNotificacoesReceiver.EXTRA_HORA, hora)
        putExtra(NotaNotificacoesReceiver.EXTRA_MINUTO, minuto)
        putExtra(NotaNotificacoesReceiver.EXTRA_CIENCIA, notificarCiencia)
        putExtra(NotaNotificacoesReceiver.EXTRA_OBSERVACAO, notificarObservacao)
      }
    }

    fun reagendarProximoDia(context: Context, intentAnterior: Intent) {
      val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      val hora = intentAnterior.getIntExtra(NotaNotificacoesReceiver.EXTRA_HORA, 8).coerceIn(0, 23)
      val minuto = intentAnterior.getIntExtra(NotaNotificacoesReceiver.EXTRA_MINUTO, 0).coerceIn(0, 59)
      val tipo = intentAnterior.getStringExtra(NotaNotificacoesReceiver.EXTRA_TIPO) ?: "alerta_completo"
      val ciencia = intentAnterior.getBooleanExtra(NotaNotificacoesReceiver.EXTRA_CIENCIA, true)
      val observacao = intentAnterior.getBooleanExtra(NotaNotificacoesReceiver.EXTRA_OBSERVACAO, true)

      val proximo =
          Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, hora)
            set(Calendar.MINUTE, minuto)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            add(Calendar.DAY_OF_YEAR, 1)
          }

      val novoIntent = criarIntentAlarme(context, hora, minuto, tipo, ciencia, observacao)
      val pendingIntent =
          PendingIntent.getBroadcast(
              context,
              REQUEST_CODE_RESUMO,
              novoIntent,
              PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
          )
      alarmManager.setAndAllowWhileIdle(
          AlarmManager.RTC_WAKEUP,
          proximo.timeInMillis,
          pendingIntent,
      )
    }
  }
}

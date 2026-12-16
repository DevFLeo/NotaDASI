package com.notadasi

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build

/**
 * Receptor de alarmes diários e gerenciador de canais de notificação do NotaDASI.
 * Usa exclusivamente APIs padrão do Android SDK para manter zero dependências externas.
 */
class NotaNotificacoesReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context, intent: Intent) {
    val titulo = intent.getStringExtra(EXTRA_TITULO) ?: "NotaDASI"
    val corpo =
        intent.getStringExtra(EXTRA_CORPO)
            ?: "Resumo diário disponível. Abra o aplicativo para conferir suas pendências."
    val tipo = intent.getStringExtra(EXTRA_TIPO) ?: "alerta_completo"

    exibirNotificacao(context, titulo, corpo, tipo)
    NotaNotificacoesModule.reagendarProximoDia(context, intent)
  }

  companion object {
    const val EXTRA_TITULO = "titulo"
    const val EXTRA_CORPO = "corpo"
    const val EXTRA_TIPO = "tipo"
    const val EXTRA_HORA = "hora"
    const val EXTRA_MINUTO = "minuto"
    const val EXTRA_CIENCIA = "notificarCiencia"
    const val EXTRA_OBSERVACAO = "notificarObservacao"

    private const val CANAL_COMPLETO = "notadasi_alerta_completo"
    private const val CANAL_SOM = "notadasi_som"
    private const val CANAL_VIBRACAO = "notadasi_vibracao"
    private const val CANAL_SILENCIOSA = "notadasi_silenciosa"

    private fun canalPorTipo(tipo: String): String =
        when (tipo) {
          "som" -> CANAL_SOM
          "vibracao" -> CANAL_VIBRACAO
          "silenciosa" -> CANAL_SILENCIOSA
          else -> CANAL_COMPLETO
        }

    private fun garantirCanais(manager: NotificationManager) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

      val somPadrao = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
      val audioAttrs =
          AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_NOTIFICATION)
              .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
              .build()

      val canalCompleto =
          NotificationChannel(
                  CANAL_COMPLETO,
                  "Alertas completos (Som e vibração)",
                  NotificationManager.IMPORTANCE_HIGH,
              )
              .apply {
                description = "Notificações institucionais prioritárias com som e vibração"
                enableVibration(true)
                setSound(somPadrao, audioAttrs)
              }

      val canalSom =
          NotificationChannel(
                  CANAL_SOM,
                  "Alertas apenas com som",
                  NotificationManager.IMPORTANCE_DEFAULT,
              )
              .apply {
                description = "Notificações institucionais com aviso sonoro e sem vibração"
                enableVibration(false)
                setSound(somPadrao, audioAttrs)
              }

      val canalVibracao =
          NotificationChannel(
                  CANAL_VIBRACAO,
                  "Alertas apenas com vibração",
                  NotificationManager.IMPORTANCE_DEFAULT,
              )
              .apply {
                description = "Notificações discretas com vibração e sem som"
                enableVibration(true)
                setSound(null, null)
              }

      val canalSilencioso =
          NotificationChannel(
                  CANAL_SILENCIOSA,
                  "Alertas silenciosos",
                  NotificationManager.IMPORTANCE_LOW,
              )
              .apply {
                description = "Registro silencioso na bandeja de notificações"
                enableVibration(false)
                setSound(null, null)
              }

      manager.createNotificationChannel(canalCompleto)
      manager.createNotificationChannel(canalSom)
      manager.createNotificationChannel(canalVibracao)
      manager.createNotificationChannel(canalSilencioso)
    }

    fun exibirNotificacao(context: Context, titulo: String, corpo: String, tipo: String) {
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
          ?: return
      garantirCanais(manager)

      val canalId = canalPorTipo(tipo)
      val intentApp =
          Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
          }
      val pendingIntent =
          PendingIntent.getActivity(
              context,
              1001,
              intentApp,
              PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
          )

      val icone = context.applicationInfo.icon.let { if (it != 0) it else R.mipmap.ic_launcher }

      val builder =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, canalId)
          } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
          }

      builder
          .setSmallIcon(icone)
          .setContentTitle(titulo)
          .setContentText(corpo)
          .setStyle(Notification.BigTextStyle().bigText(corpo))
          .setContentIntent(pendingIntent)
          .setAutoCancel(true)

      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        @Suppress("DEPRECATION")
        when (tipo) {
          "som" -> {
            builder.setDefaults(Notification.DEFAULT_SOUND)
            builder.setPriority(Notification.PRIORITY_DEFAULT)
          }
          "vibracao" -> {
            builder.setDefaults(Notification.DEFAULT_VIBRATE)
            builder.setPriority(Notification.PRIORITY_DEFAULT)
          }
          "silenciosa" -> {
            builder.setPriority(Notification.PRIORITY_LOW)
          }
          else -> {
            builder.setDefaults(Notification.DEFAULT_ALL)
            builder.setPriority(Notification.PRIORITY_HIGH)
          }
        }
      }

      val notifId = ((System.currentTimeMillis() and 0x7FFFFFFFL).toInt()).coerceAtLeast(1)
      try {
        manager.notify(notifId, builder.build())
      } catch (_: SecurityException) {
        // Permissão POST_NOTIFICATIONS negada ou revogada pelo usuário no Android 13+
      }
    }
  }
}

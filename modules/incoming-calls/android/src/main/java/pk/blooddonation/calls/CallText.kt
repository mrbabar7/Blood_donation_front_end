package pk.blooddonation.calls

/** Words of the notifications and the incoming call screen, in the language chosen in the app. */
internal class CallText(val urdu: Boolean) {
  private fun pick(en: String, ur: String) = if (urdu) ur else en

  val channelIncoming get() = pick("Incoming calls", "آنے والی کالز")
  val channelOngoing get() = pick("Call in progress", "جاری کال")
  val channelMissed get() = pick("Missed calls", "مسڈ کالز")
  val someone get() = pick("Someone", "کوئی")
  val incoming get() = pick("Incoming voice call", "آنے والی وائس کال")
  val accept get() = pick("Accept", "قبول کریں")
  val reject get() = pick("Reject", "مسترد کریں")
  val connecting get() = pick("Connecting…", "رابطہ ہو رہا ہے…")
  val ongoing get() = pick("Voice call", "وائس کال")
  val hangUp get() = pick("End call", "کال ختم کریں")
  val over get() = pick("Call ended", "کال ختم ہو گئی")
  val elsewhere get() = pick("Answered on another phone", "دوسرے فون پر جواب دیا گیا")
  val offline get() = pick("No connection. Try again.", "رابطہ نہیں ہے۔ دوبارہ کوشش کریں۔")
  val microphone get() = pick("Allow the microphone to answer this call.", "کال کا جواب دینے کے لیے مائیکروفون کی اجازت دیں۔")
  val tapForCalls get() = pick("Tap to see your calls", "اپنی کالز دیکھنے کے لیے ٹیپ کریں")

  /** One caller: "3 missed calls from Ali". */
  fun missedFrom(name: String, n: Int) =
    if (n == 1) pick("Missed call from $name", "$name کی مسڈ کال") else pick("$n missed calls from $name", "$name کی $n مسڈ کالز")
  fun missed(n: Int) = if (n == 1) pick("1 missed call", "1 مسڈ کال") else pick("$n missed calls", "$n مسڈ کالز")
  fun callers(callers: List<Pair<String, Int>>, more: Int): String {
    val names = callers.map { (name, n) -> if (n > 1) "$name ($n)" else name }
    return (if (more > 0) names + pick("+$more more", "+$more مزید") else names).joinToString(pick(", ", "، "))
  }
}

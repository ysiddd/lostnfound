import json
import time

from . import db as d
from . import sarvam as ai
from .service import one

templates = dict(
    hi="आपका सामान मिल गया है। कृपया पहचान बताकर स्कूल कार्यालय से ले जाएँ।",
    mr="तुमची वस्तू सापडली आहे. कृपया ओळख पटवून शाळेच्या कार्यालयातून घेऊन जा.",
    kn="ನಿಮ್ಮ ವಸ್ತು ಸಿಕ್ಕಿದೆ. ಗುರುತು ತಿಳಿಸಿ ಶಾಲೆಯ ಕಚೇರಿಯಿಂದ ಪಡೆದುಕೊಳ್ಳಿ.",
    ta="உங்கள் பொருள் கிடைத்துள்ளது. பள்ளி அலுவலகத்தில் அடையாளம் கூறிப் பெற்றுக்கொள்ளுங்கள்.",
    te="మీ వస్తువు దొరికింది. పాఠశాల కార్యాలయంలో గుర్తులు చెప్పి తీసుకోండి.",
    bn="আপনার জিনিসটি পাওয়া গেছে। পরিচয় দিয়ে স্কুল অফিস থেকে নিয়ে যান।",
    gu="તમારી વસ્તુ મળી છે. ઓળખ આપીને શાળાની ઓફિસમાંથી લઈ જાઓ.",
    ml="നിങ്ങളുടെ സാധനം കിട്ടിയിട്ടുണ്ട്. അടയാളം പറഞ്ഞ് സ്കൂൾ ഓഫീസിൽ നിന്ന് വാങ്ങുക.",
    pa="ਤੁਹਾਡੀ ਚੀਜ਼ ਮਿਲ ਗਈ ਹੈ। ਪਛਾਣ ਦੱਸ ਕੇ ਸਕੂਲ ਦਫ਼ਤਰ ਤੋਂ ਲੈ ਜਾਓ।",
    od="ଆପଣଙ୍କ ଜିନିଷ ମିଳିଛି। ପରିଚୟ ଦେଇ ସ୍କୁଲ ଅଫିସରୁ ନେଇ ଯାଆନ୍ତୁ।",
)


def generate(report, lang, voice):
    t = time.monotonic()
    r = one(
        """SELECT s.name,s.parent,i.profile FROM students s JOIN registered_items i ON s.id=i.student JOIN found_reports f ON f.item=i.code WHERE f.code=? AND f.status='matched_hold'""",
        report,
    )
    title = json.loads(r["profile"])["title"]
    english = f"Hello! We found a possible match for {r['name']}’s {title}. Please visit the school office and describe a private detail to collect it."
    msg = english if lang == "en" else ai.translate(english, "en-IN", lang + "-IN")
    model = "English draft" if lang == "en" else "mayura:v1"
    if not msg:
        msg = f"{r['name']} · {title}\n" + templates[lang]
        model = "Local template"
        d.trace("Alert", model, t)
    audio = ""
    if voice:
        data = ai.speak(msg, lang + "-IN")
        if data:
            name = d.code("alert") + ".wav"
            (d.MEDIA / name).write_bytes(data)
            audio = "/media/" + name
            model += " + bulbul:v3"
    id = d.write(
        "INSERT INTO notifications VALUES(NULL,?,?,?,?,?,?,?,?,?)",
        report,
        r["parent"] or r["name"],
        lang,
        english,
        msg,
        audio,
        model,
        "draft",
        d.now(),
    )
    return one("SELECT * FROM notifications WHERE id=?", id)

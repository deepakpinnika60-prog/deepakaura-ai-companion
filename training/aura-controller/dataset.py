"""Developer-authored synthetic utterances. No private chats or provider calls.

Each line is a distinct utterance, not a response template. Splits are authored
separately; evaluation sentences never enter the optimizer.
"""
TRAIN = {
    "english": {
        "conversation": """hello how are you today
thanks for listening to me
I feel anxious about my exams
I had a wonderful day with friends
I am tired and need someone to talk to
that sounds good to me
I disagree with what you said
can we talk for a moment
my name is Mira please remember it
I prefer short answers from now on
please forget my previous preference
you misunderstood what I meant""",
        "explain": """explain how photosynthesis works
what is the difference between a list and a tuple
how would someone build a calculator explain the process
teach me the basics of gravitational forces
why does a rainbow have different colors
describe how memory works in an assistant
how do I solve a quadratic equation
explain the logic of reversing an array in python
what does this error mean in javascript
how does an electric motor work
explain how to research a topic without doing it
what are the steps involved in designing a game""",
        "research": """find current evidence about solar energy costs
look up the latest official inflation figures
search for recent studies on sleep and memory
check the current weather in Hyderabad
verify this claim using primary sources
compare recent smartphone prices online
find the official documentation for this library
research the latest battery recycling technology
look for scientific sources about climate change
search the web for this year's admission dates
check whether this product is available today
find updated government guidance on travel""",
        "build": """create a working calculator app for me
write a runnable python script to sort these numbers
make a playable chess game
generate a complete javascript counter
build an expense tracker with editable entries
implement this sorting function with tests
fix the bug in this supplied code
make an interactive timer with start and stop
write the html and css for a landing page
create a working notes application
implement a unit converter in javascript
generate a runnable quiz app""",
    },
    "tanglish": {
        "conversation": """ela unnav bro
nenu baagunnanu nuvvu cheppu
naaku exam tension ekkuvaga undi
ee roju chala happy ga unna
konchem maatladali neetho
nuvvu cheppindi naaku nachaledu
naa peru Kavya gurthupettuko
ippati nunchi chinna replies ivvu
paatha preference marchipo
naaku nidra raavatledu
thanks ra baga help chesav
nenu annadi adi kaadu""",
        "explain": """photosynthesis ela pani chestundo vivarinchu
python array reverse logic enti
calculator ela build cheyalo explain chey
gravity enduku untundo cheppu
rainbow rangulu ela vasthayi
assistant memory ela panichestundi
quadratic equation ela solve cheyali
javascript error artham enti
electric motor gurinchi nerpinchu
game design steps ela untayi
research cheyadam ante enti explain chey
list tuple madhya teda cheppu""",
        "research": """latest solar energy costs search chesi cheppu
ippati inflation numbers official sources lo choodu
sleep memory studies kothavi vethuku
Hyderabad weather ippudu ela undo check chey
ee claim nijamo sources tho verify chey
phone prices online lo compare chesi choodu
library official documentation vethiki ivvu
battery recycling latest research chesi cheppu
climate change ki scientific sources techuko
ee year admission dates internet lo choodu
ee product ippudu available undo check chey
travel rules kothavi official website lo choodu""",
        "build": """naaku working calculator app create chey
numbers sort chese python script rayi
aadukune chess game tayaru chey
javascript counter code mottham ivvu
expense tracker build chesi ivvu
sorting function tests tho implement chey
ee code lo bug fix chesi ivvu
start stop timer app tayaru chey
landing page html css rayi
notes application create chesi pettu
javascript unit converter code rayi
runnable quiz app build chey""",
    },
    "other": {
        "conversation": """bonjour comment allez vous
je suis fatigué aujourd'hui
hola cómo estás amigo
estoy preocupado por mis exámenes
guten morgen wie geht es dir
ich möchte mit dir sprechen
ciao come stai oggi
sono molto felice oggi
selamat pagi apa kabar
saya merasa lelah hari ini
olá como você está
estou triste e preciso conversar""",
        "explain": """explique comment fonctionne la photosynthèse
comment construire une calculatrice explique seulement
explica cómo funciona un motor eléctrico
qué diferencia hay entre estas listas
erkläre wie die schwerkraft funktioniert
was bedeutet dieser fehler
spiega come funziona la memoria
come si risolve questa equazione
jelaskan cara kerja energi matahari
apa perbedaan kedua metode ini
explique como funciona a gravidade
qual é o significado deste erro""",
        "research": """cherche les dernières études scientifiques
vérifie les prix actuels en ligne
busca las noticias más recientes
comprueba las fuentes oficiales
suche aktuelle wissenschaftliche quellen
prüfe die heutigen wetterdaten
cerca studi scientifici recenti
verifica i prezzi attuali online
cari berita terbaru hari ini
periksa sumber resmi tentang cuaca
pesquise os estudos mais recentes
verifique os preços atuais na internet""",
        "build": """crée une application de calculatrice
écris un programme python complet
crea un juego de ajedrez funcional
escribe el código para un temporizador
erstelle eine funktionierende notizen app
schreibe ein python programm
crea una applicazione per le spese
scrivi il codice di un gioco
buat aplikasi catatan yang berfungsi
tulis program python untuk mengurutkan angka
crie um aplicativo de calculadora
escreva um jogo em javascript""",
    },
}

# Distinct utterances, not random template variants of the training rows.
VALIDATION = [
    ("english", "conversation", "I am feeling overwhelmed and want to talk"),
    ("english", "explain", "Explain why stars emit light"),
    ("english", "research", "Look up today's exchange rates from official sources"),
    ("english", "build", "Write a working stopwatch application"),
    ("tanglish", "conversation", "naaku chala alasataga undi maatladathava"),
    ("tanglish", "explain", "stars velugu ela isthayo cheppu"),
    ("tanglish", "research", "ivala exchange rates official ga vethuku"),
    ("tanglish", "build", "stopwatch application code rayi"),
    ("other", "conversation", "je voudrais discuter avec toi"),
    ("other", "explain", "explica por qué brillan las estrellas"),
    ("other", "research", "suche die aktuellen wechselkurse"),
    ("other", "build", "crea un programma per un cronometro"),
]

TEST = [
    ("english", "conversation", "How have you been lately"),
    ("english", "conversation", "I failed an interview and feel disappointed"),
    ("english", "conversation", "Remember that I now live in Pune"),
    ("english", "conversation", "Forget my old address"),
    ("english", "explain", "How do neurons communicate with one another"),
    ("english", "explain", "Explain the construction of a budget app without writing code"),
    ("english", "explain", "Why do objects float in water"),
    ("english", "explain", "What makes this mathematical proof incorrect"),
    ("english", "research", "Find new publications on ocean plastic pollution"),
    ("english", "research", "Check today's train timetable on the official website"),
    ("english", "research", "Investigate this claim and show reliable references"),
    ("english", "research", "Look up the current price of gold"),
    ("english", "build", "Implement a to do list with a delete button"),
    ("english", "build", "Create executable code for a temperature converter"),
    ("english", "build", "Repair this broken multiplication function"),
    ("english", "build", "Make a playable memory card game"),
    ("tanglish", "conversation", "chala tired ga undi bro naku"),
    ("tanglish", "conversation", "interview poindi naaku baadha ga undi"),
    ("tanglish", "conversation", "ippudu Pune lo untunna gurthupettuko"),
    ("tanglish", "conversation", "naa paatha address marchipo"),
    ("tanglish", "explain", "neurons okadanitho okati ela communicate chestayi"),
    ("tanglish", "explain", "budget app ela chestaro cheppu code vaddu"),
    ("tanglish", "explain", "neellalo vasthuvulu enduku teluthayi"),
    ("tanglish", "explain", "ee proof lo thappu ekkada undo vivarinchu"),
    ("tanglish", "research", "ocean plastic gurinchi kottha papers vethuku"),
    ("tanglish", "research", "ivala train timings official site lo check chey"),
    ("tanglish", "research", "ee vishayam nijamo references tho choodu"),
    ("tanglish", "research", "gold rate ippudu entha internet lo choodu"),
    ("tanglish", "build", "delete button tho todo app tayaru chey"),
    ("tanglish", "build", "temperature converter runnable code ivvu"),
    ("tanglish", "build", "ee multiplication function sarichesi ivvu"),
    ("tanglish", "build", "play cheyagalige memory cards game chey"),
    ("other", "conversation", "me siento solo y quiero hablar"),
    ("other", "explain", "pourquoi les objets flottent dans l'eau"),
    ("other", "research", "cerca le pubblicazioni nuove sulla plastica"),
    ("other", "build", "buat permainan kartu yang bisa dimainkan"),
    ("other", "conversation", "ich bin enttäuscht über mein ergebnis"),
    ("other", "explain", "como os neurônios se comunicam"),
    ("other", "research", "busca el horario oficial de trenes de hoy"),
    ("other", "build", "écris une fonction qui convertit les températures"),
]

def rows():
    result = []
    for language, tasks in TRAIN.items():
        for intent, lines in tasks.items():
            for text in lines.splitlines():
                result.append({"split": "train", "language": language, "intent": intent, "text": text})
    for split, examples in [("validation", VALIDATION), ("test", TEST)]:
        result.extend(dict(split=split, language=l, intent=i, text=t) for l, i, t in examples)
    return result
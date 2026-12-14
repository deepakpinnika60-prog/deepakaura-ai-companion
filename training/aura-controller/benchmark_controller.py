"""Benchmark 1: fresh controller prompts. NEVER used for fitting, selection,
calibration or thresholds. Written after V5 training rows were frozen.
Intent "ambiguous" means the correct behaviour is abstention.
"""
EN = {
"conversation": """had the weirdest dream last night
my plants are finally growing
i'm kinda nervous to text her back
can you just talk with me for a bit
today i cried in the office washroom
feeling grateful for my friends today
dude i just burnt my rice
i think i'm overthinking everything
nobody came to my birthday
just got back from a long run, feeling great
ugh traffic was horrible
my dog is sick and i'm worried
i finally said no to my manager
i'm hungry but too lazy to cook
my sister is getting married next month yay
sometimes i feel invisible at home
lmao you're hilarious
i hate group projects so much
wanted to share some good news, i passed
i feel like giving up on everything today
it's my first day in a new city
im scared of the dark still lol
my best friend moved abroad
the movie made me so emotional
just tell me something nice
i'm proud of myself for waking up early
my laptop died in the middle of the exam
feeling kinda empty this sunday
thanks for being here
i think i need a break from social media
we won the match today
my grandma told me old stories tonight
i'm so anxious about the interview
honestly life is pretty good right now
my roommate is so annoying
sigh another boring lecture
i keep procrastinating and feel bad
listen, i dont want solutions
i feel happy for no reason
my parents are fighting again
bro i aced the presentation
i'm lonely after shifting jobs
just a random hello from me
my phone screen cracked today
ok goodnight talk tomorrow
feeling nostalgic about school
that's so sweet of you
i messed up a friendship
cant stop smiling today
it's been a long week""",
"explain": """how does a solar panel generate electricity
what's the difference between a virus and bacteria
why do we have leap years
explain how compound words form in english
what does a cpu cache do
how do noise cancelling headphones work
why is the ocean salty
what is the difference between weather and climate
explain how a bill becomes law in india
how do bees make honey
what is a hash function
explain supply and demand simply
why do cats purr
how does gps find my location
what is dark matter in simple words
explain the difference between let and const
how do batteries store energy
why do we yawn
what is an index in a database
explain how mutual funds work
what is the purpose of a constitution
how does sound travel
why do stars twinkle
explain what a docker container is conceptually
how does the stock market work in general
what is the difference between http and https
why is exercise good for the brain
explain photosynthesis vs respiration
how do airplanes navigate
what is a neural network layer
why do we need sleep
explain what gdp means
how does a microwave heat food
what's the theory of evolution in brief
explain object oriented programming concepts
how does encryption keep data safe
why do magnets attract
what is a black hole
how do tides happen
explain the concept of time complexity
what is the role of mitochondria
why do some people need glasses
how does rain form
explain what a variable is in programming
what is the difference between empathy and sympathy
how do elections work in a democracy
why does metal feel colder than wood
explain what an operating system does
what does it mean to be carbon neutral
how does memory caching speed up websites""",
"research": """what's the weather forecast for tomorrow in vizag
latest news about chandrayaan mission
current price of bitcoin
did the government extend the itr deadline
who is leading the ipl points table now
latest unemployment rate in india
check today's silver rate
is there a cyclone warning for andhra coast
recent studies on screen time for kids
what's the newest version of python released
find the latest reviews of the new marvel movie
are banks open this saturday
check if amazon has a sale today
current repo rate set by rbi
who won the latest national award for best film
find the official ssc exam schedule
latest traffic updates on orr hyderabad
what is the aqi in delhi today
look up the new rules for driving licence renewal
search for the latest research on alzheimer's
what did the finance minister say in today's budget
is the tirupati temple open today
current status of my train pnr 4512367890
latest smartphone launches this week
check the onion prices in the market today
find recent articles about ai regulation in europe
what's the score in the india vs australia test
how many medals did india win so far this olympics
is it going to rain in bangalore tonight
look up current visa processing times for usa
find the newest guidelines from who on diabetes
search the cheapest flights to goa next week
latest exchange rate euro to rupee
did tesla launch in india yet
recent news about the new education policy
find this week's top songs on spotify india
check the current status of the monsoon arrival
what time is sunset today in hyderabad
latest results of the state assembly bypolls
find verified info about this viral whatsapp message
whats the current market cap of reliance
check if the new metro station opened
find the latest cricket world cup schedule
recent price drop on oneplus phones
search for current job openings at infosys
latest health advisory for dengue
what's new in the latest android update
find out if schools are closed due to rain
current fuel prices in mumbai
latest gold price trend this month""",
"build": """write a python program to count vowels in a string
build me a stopwatch web app
make a memory card matching game
create a react component for a star rating
code a simple calculator in c
write a script that downloads images from a list of urls
generate an html page with a contact form
build a rock paper scissors game
fix my code, it says index out of range
write a sql query to get the top 5 salaries
make a expense splitter app for friends
create a javascript function to debounce input
build a typing speed test game
write unit tests for this add function
implement a stack using arrays in python
make a quiz app with a timer
create a kanban board ui
code a currency converter in javascript
write a program to print fibonacci numbers
build a 2048 game
create a dark mode toggle with css and js
debug why my api returns 500
write a function to merge two sorted arrays
make a habit tracker web app
code a rest api in express for todos
create a drawing canvas app
write a python script to read a csv and plot it
build a random quote generator page
implement a linked list in typescript
make a pong game in the browser
write a shell command to find large files and script it
create a recipe finder app interface
code a temperature converter
build an image slider component
write a program that checks prime numbers
make a sudoku solver in python
create a responsive portfolio page code
fix the css so my div centers
write a cron script that sends a reminder
build a breakout brick game
implement quicksort with comments
make a word counter tool
create a json formatter app
code a simple bank account class
write a discord bot that replies hello
build a minesweeper game
make a qr code generator page
write a chrome extension that blocks a site
create a grade calculator for students
code a pagination component in react""",
"identity": """what is your purpose
are you the same as claude
who programmed you
do you store my data
can you think on your own
are you open source
what powers your answers
who is behind this app
can you see images i send
are you a real person typing
do you know who i am
what is aura max
which ai company made you
can you speak telugu
what happens to my messages
do you have a body
are you smarter than humans
can you send emails for me
is this the official aura app
how were you built
do you get tired
can you set reminders yourself
what data do you collect
are you connected to the internet
who is deepak pinnika to you
can you lie to me
are you trained on my chats
what's your full name
can you call my friend
which version are you
do you have opinions
are you sentient
what is aura live
can you watch videos
who maintains you
are you free forever
can you read my files
what makes you different from chatgpt
do you understand emotions
can you write in hindi
what are you not allowed to do
are you a google product
who decides your rules
can you remember this conversation tomorrow
are you meta ai
is aura made in india
what can you help me build
do you have a creator
how private are you
what is your favourite thing about yourself""",
}
TG = {
"conversation": """ninna raatri vintha kala vachindi
naa mokkalu perugutunnayi chusi happy
aame ki reply cheyyalante bayam ga undi
konchem sepu naatho matladu
office lo edchesanu ivala
friends unnanduku thanks anipistundi
annam maadipoyindi ra
anni over ga alochistunna
naa birthday ki evaru raaledu
running chesi vachanu super feeling
traffic worst ra ivala
kukka ki health baledu tension ga undi
manager ki no cheppesanu finally
aakali ga undi kani vandadaniki badhakam
akka pelli vachhe nela
intlo nenu evariki kanipinchanu anipistundi
nuvvu chala funny ra
group projects ante chiraku
pass ayyanu ra good news
anni vadilesi vellipovalani undi
kotha city lo first day
ippatiki cheekati ante bayam
best friend foreign vellipoyadu
cinema chusi edupu vachindi
edaina manchi maata cheppu
early lechanu proud ga undi
exam madhyalo laptop aagipoyindi
sunday chala khali ga undi
thanks unnanduku
social media nunchi break kavali
ivala match gelicham
ammamma paatha kathalu cheppindi
interview ante bhayam ga undi
life ippudu bagane undi
roommate chala irritating
malli boring class
pani vaayida vestunna guilty ga undi
vinu solutions vaddu
emi kaaranam lekunda happy ga unna
amma nanna malli godava padutunnaru""",
"explain": """solar panel current ela tayaru chestundi
virus bacteria madhya teda enti
leap year enduku untundi
cpu cache em chestundi
noise cancelling headphones ela pani chestayi
samudram enduku uppu ga untundi
weather climate madhya difference enti
bill law ela avutundi india lo
teneteegalu tene ela chestayi
hash function ante enti
supply demand simple ga cheppu
gps mana location ela kanukuntundi
dark matter ante simple ga enti
let const madhya teda cheppu
battery energy ela store chestundi
aavulinta enduku vastundi
database lo index ante enti
mutual funds ela work avutayi
sound ela travel avutundi
nakshatralu enduku merustayi
docker container concept enti
http https difference enti
exercise brain ki enduku manchidi
microwave food ni ela vedi chestundi
oop concepts vivarinchu
encryption data ni ela safe ga unchutundi
black hole ante enti
alalu potu ela vastundi
time complexity concept cheppu
mitochondria pani enti
varsham ela padutundi
programming lo variable ante enti
empathy sympathy madhya teda
elections ela jarugutayi
operating system em chestundi
carbon neutral ante enti
caching website ni ela fast chestundi
gdp ante enti ra
magnets enduku aakarshistayi
nidra enduku avasaram""",
"research": """repu vizag lo weather ela untundi
chandrayaan latest news enti
bitcoin price ippudu enta
itr deadline extend chesara
ipl points table lo evaru top lo unnaru
ivala silver rate enta
andhra coast ki cyclone warning unda
python kotha version edi release ayyindi
kotha marvel movie reviews choodu
ee saturday banks open aa
amazon lo ivala sale unda
rbi repo rate ippudu enta
ssc exam schedule official ga choodu
orr meeda traffic ela undi ippudu
delhi lo ivala aqi enta
driving licence renewal kotha rules vethuku
ivala budget lo finance minister em chepparu
tirupati temple ivala open aa
naa pnr status check chey
ee vaaram kotha phones evi
market lo ullipaya rate ivala enta
india australia test score enta
bangalore lo raatri varsham padutunda
usa visa processing time ippudu enta
goa ki cheap flights vethuku
euro rupee rate enta
tesla india lo launch ayyinda
kotha education policy news enti
monsoon ekkadi varaku vachindi
hyderabad lo sunset eppudu ivala
bypoll results latest enti
ee viral whatsapp message nijamo verify chey
reliance market cap enta ippudu
kotha metro station open ayyinda
infosys lo jobs unnaya vethuku
dengue health advisory latest enti
android kotha update lo em vachayi
varsham valla schools close chesara
mumbai lo petrol rate enta
ee nela gold rate trend ela undi""",
"build": """string lo vowels count chese python program rayi
stopwatch web app build chey
memory card game chey
react lo star rating component rayi
c lo simple calculator code chey
urls list nunchi images download chese script rayi
contact form unna html page chey
rock paper scissors game rayi
index out of range error fix chey
top 5 salaries ki sql query rayi
friends kosam expense split app chey
javascript debounce function rayi
typing speed test game build chey
ee add function ki unit tests rayi
python lo stack implement chey
timer tho quiz app chey
kanban board ui chey
currency converter javascript lo rayi
fibonacci numbers print chese program
2048 game build chey
dark mode toggle css js tho chey
naa api 500 enduku istundo debug chey
rendu sorted arrays merge chese function
habit tracker web app chey
express lo todo rest api rayi
drawing canvas app build chey
csv chadivi plot chese python script
random quote generator page chey
typescript lo linked list implement chey
browser lo pong game chey
recipe finder app interface build chey
temperature converter code rayi
image slider component chey
prime number check program rayi
python lo sudoku solver rayi
portfolio page responsive code ivvu
naa div center ayyela css fix chey
quicksort comments tho implement chey
word counter tool chey
json formatter app build chey""",
"identity": """nee purpose enti
nuvvu claude lanti vaada
ninnu evaru program chesaru
naa data store chestava
nuvvu sonthanga alochinchagalava
nuvvu open source aa
nee answers ekkadi nunchi vastayi
ee app venaka evaru unnaru
nenu pampe images chudagalava
nuvvu nijam manishi aa
nenu evaro neeku telusa
aura max ante enti
ninnu e ai company chesindi
nuvvu telugu matladagalava
naa messages em avutayi
neeku body unda
nuvvu manushula kante telivaina vaada
naa kosam emails pampagalava
idi official aura app aa
ninnu ela build chesaru
neeku alasata vastunda
nuvve reminders pettagalava
nuvvu e data collect chestav
nuvvu internet ki connect ayyava
deepak pinnika neeku em avutaru
nuvvu abaddam cheptava
naa chats tho train chesara ninnu
nee full peru enti
naa friend ki call cheyagalava
nuvvu e version
neeku opinions unnaya
aura live ante enti
nuvvu videos chudagalava
ninnu evaru maintain chestaru
nuvvu eppatiki free aa
naa files chadavagalava
chatgpt ki neeku teda enti
neeku emotions ardham avutaya
nuvvu cheyyakudanivi enti
aura india lo chesinda""",
}
OTHER = """conversation|aaj bahut thak gaya hoon yaar
conversation|mera din accha nahi tha
conversation|ఈ రోజు చాలా సంతోషంగా ఉంది
conversation|నాకు బోర్ కొడుతోంది
conversation|me siento solo esta noche
conversation|ich bin heute sehr müde
conversation|आज मेरा मन उदास है
conversation|je m'ennuie un peu
explain|bijli kaise banti hai samjhao
explain|gravity kya hoti hai
explain|వర్షం ఎలా పడుతుంది వివరించు
explain|కంప్యూటర్ ఎలా పని చేస్తుంది
explain|¿por qué el cielo es azul?
explain|wie funktioniert ein computer
explain|प्रकाश संश्लेषण क्या है समझाइए
explain|comment fonctionne internet
research|aaj petrol ka rate kya hai
research|kal mausam kaisa rahega
research|ఈ రోజు బంగారం ధర ఎంత
research|తాజా వార్తలు ఏమిటి
research|¿cuál es el precio del dólar hoy?
research|aktuelle nachrichten aus indien
research|आज का मौसम कैसा है
research|quel temps fera-t-il demain à paris
build|mere liye ek calculator app banao
build|python mein sorting ka code likho
build|ఒక టోడో యాప్ కోడ్ రాయి
build|పైథాన్ లో గేమ్ తయారు చేయి
build|crea un juego de serpiente en javascript
build|schreibe ein python programm für primzahlen
build|मेरे लिए एक वेबसाइट का कोड लिखो
build|crée une application de liste de tâches
identity|tumhara naam kya hai
identity|tumhe kisne banaya hai
identity|నిన్ను ఎవరు తయారు చేశారు
identity|నువ్వు ఎవరు
identity|¿quién eres tú?
identity|wer hat dich gemacht
identity|तुम कौन हो
identity|qui t'a créé"""
AMBIGUOUS = """english|hmm
english|ok
english|what about it
english|and then
english|tell me more
english|do that again
english|this one
english|same as before
english|why
english|interesting
english|can you
english|that thing we discussed
english|python
english|weather
english|aura
english|help
english|idk
english|yes please
english|no
english|continue
tanglish|sare
tanglish|inkem
tanglish|adi cheppu
tanglish|malli
tanglish|enduku
tanglish|avuna
tanglish|haa
tanglish|cheppu ra
tanglish|ade
tanglish|ok ra"""

def benchmark_rows():
    out = []
    for language, table in [("english", EN), ("tanglish", TG)]:
        for intent, block in table.items():
            out.extend(dict(split="fresh", language=language, intent=intent, text=t, family="benchmark-v5") for t in block.splitlines() if t.strip())
    for line in OTHER.splitlines():
        intent, text = line.split("|", 1)
        out.append(dict(split="fresh", language="other", intent=intent, text=text, family="benchmark-v5"))
    for line in AMBIGUOUS.splitlines():
        language, text = line.split("|", 1)
        out.append(dict(split="fresh", language=language, intent="ambiguous", text=text, family="benchmark-v5"))
    return out

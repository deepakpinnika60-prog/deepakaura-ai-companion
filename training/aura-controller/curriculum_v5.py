"""V5 developer-authored rows: natural, informal, misspelled and code-mixed.

Written independently of every evaluation file (no benchmark row was viewed
while writing these). Classification inputs only; never answer templates.
"""
TRAIN = {
"english": {
"conversation": """hey whats up
lol that was so random
ugh mondays are the worst
my cat knocked my coffee over again
i got the job!!!
honestly i'm just bored rn
im so done with today
my mom keeps comparing me to my cousin
cant sleep, mind is racing
just wanted to say hi
miss my college days ngl
i failed my driving test again
you're actually kinda funny
feeling low, dont fix it just hang out
good night aura
i think my boss hates me
we broke up last week
weekend plans got cancelled sigh
it's raining and i love it
not in the mood to study
haha okay fair point
my little brother made me laugh today""",
"explain": """whats the diff between ram and storage
why is the sky blue tho
how do vaccines actually work
explain recursion like im five
what does compound interest mean
why do we get hiccups
can u explain how wifi works
what is inflation in simple terms
how does a credit score get calculated
explain what an api is
why do onions make you cry
what's the point of unit tests
how do planes stay in the air
explain big o notation with an example
what causes earthquakes
how is a promise different from a callback
what is the meaning of opportunity cost
why does ice float on water
explain the water cycle quickly
how does git branching work conceptually
what makes a good resume in general
how does a refrigerator keep food cold""",
"research": """whats the latest news on the election results
current gold rate in vijayawada today
is the metro running today in hyderabad
what did the rbi announce this week
latest iphone price in india right now
check if the exam date got postponed
who won yesterday's cricket match
any recent updates on the monsoon forecast
find reviews for the newest samsung phone
what are todays petrol prices
search for train tickets availability tomorrow
look up the current dollar to rupee rate
is there a holiday declared tomorrow
recent research on intermittent fasting results
whats trending on the stock market today
find the official notification for group 2 jobs
check the live score please
when is the next solar eclipse visible from india
latest covid guidelines for travel
find news about the new tax regime changes
what's the current population of india
check flight status for indigo 6e 512""",
"build": """code me a todo list in react
write a python function to check palindromes
make a snake game i can play
build a bmi calculator webpage
give me sql to find duplicate emails
write a bash script that backs up a folder
create a login form with validation
fix this: TypeError undefined is not a function
make a weather widget ui
generate a flappy bird clone
write a regex to validate phone numbers and the code using it
build a pomodoro timer app
create a tic tac toe game for two players
write me a script to rename files in bulk
convert this python code to javascript
debug my for loop it never ends
make a password generator tool
build a simple chat ui with html css js
implement binary search in java
write a node api endpoint for user signup
create a markdown previewer app
code a dice rolling app""",
"identity": """who are you
are you chatgpt
what model are you running on
who made you aura
are you better than gemini
do you remember our past chats
can you see my screen
what can't you do
are you alive
is deepak your developer
what languages can you talk in
are my chats private with you
which company owns you
can you browse the internet yourself
do you have a name
what are your features
are you free to use
can you make phone calls
who trained the models you use
what version of aura is this
can you learn from me
are you a bot or a person""",
},
"tanglish": {
"conversation": """emaindi ra ivala bore kodutundi
nenu job lo select ayyanu ra
amma tho godava ayyindi
nidra pattatledu ra
em chestunnav ippudu
chala lonely ga anipistundi
nuvvu baga matladutav
ivala mood baledu
friends andaru busy ga unnaru
haha super ra
bus miss ayyindi malli
exam fail ayyanu bro
naa crush reply ivvatledu
weekend plans cancel ayyayi
vaana padutundi chala bagundi
boss tho problem undi ra
just hi cheppalani vachanu
konchem time pass cheddam
inti gurthostundi
chala tired ga unna ivala
nuvvu naa best friend ra
nannu evaru ardham chesukoru""",
"explain": """ram storage madhya difference enti
aakasam blue ga enduku untundi
vaccine ela pani chestundi
recursion simple ga cheppu
compound interest ante enti
wifi ela work avutundi
inflation ante easy ga cheppu
credit score ela calculate chestaru
api ante enti ra
ullipaya koste kallu enduku neellu vastayi
unit tests enduku rayali
flight gaali lo ela untundi
big o notation example tho cheppu
bhookampalu enduku vastayi
promise callback madhya teda enti
ice neeti meeda enduku telutundi
water cycle short ga cheppu
git branching concept ga ela untundi
fridge ela chalaga unchutundi
manchi resume lo em undali
interest rates penchithe em avutundi
blockchain ante simple ga vivarinchu""",
"research": """ivala gold rate enta undi
metro ivala nadustunda check chey
rbi ee vaaram em announce chesindi
iphone price ippudu enta undi india lo
exam date postpone ayyindha choodu
ninna match evaru gelicharu
monsoon latest update enti
kotha samsung phone reviews vethuku
ivala petrol rate enta
repu train tickets unnaya check chey
dollar rupee rate ippudu enta
repu holiday unda
stock market ivala ela undi
group 2 notification official site lo choodu
live score cheppu ra
next grahanam eppudu india lo kanipistundi
kotha tax regime changes news vethuku
indigo flight status check chey
election results latest enti
tirumala darshan tickets availability choodu
ap weather ivala ela undi
kotha movie reviews online lo choodu""",
"build": """react lo todo list code rayi
palindrome check chese python function rayi
aadukune snake game chey
bmi calculator webpage build chey
duplicate emails kanukune sql ivvu
folder backup bash script rayi
validation tho login form create chey
ee error fix chey undefined is not a function
weather widget ui tayaru chey
flappy bird lanti game chey
pomodoro timer app build chey
iddaru aade tic tac toe game rayi
files bulk rename script rayi
ee python code ni javascript ki marchu
naa loop aagatledu debug chey
password generator tool chey
html css js tho chat ui build chey
java lo binary search implement chey
user signup node api endpoint rayi
dice roll app code chey
markdown previewer app tayaru chey
quiz game javascript lo rayi""",
"identity": """nuvvu evaru
nuvvu chatgpt aa
ee model meeda nadustunnav
ninnu evaru chesaru aura
nuvvu gemini kante better aa
mana paatha chats gurthunnaya
naa screen chudagalava
nuvvu em cheyyalevu
nuvvu bratiki unnava
deepak nee developer aa
nuvvu e languages matladagalavu
naa chats private aa
ninnu e company own chestundi
nuvve internet browse chestava
nee peru enti
nee features enti
nuvvu free aa
nuvvu phone call cheyagalava
nuvvu vaade models evaru train chesaru
idi aura e version
nuvvu naa nunchi nerchukuntava
nuvvu bot aa manishi aa""",
},
"other": {
"conversation": """yaar aaj mood kharab hai
kya haal hai bhai
estoy aburrido hoy
je suis content aujourd'hui""",
"explain": """samjhao photosynthesis kaise hota hai
inflation ka matlab kya hai
explique la inflación en palabras simples
pourquoi le ciel est bleu""",
"research": """aaj ka sone ka bhav kya hai
kal ka match kisne jeeta
busca el precio actual del oro
quelles sont les nouvelles du jour""",
"build": """ek python script likho jo files rename kare
mere liye todo app banao
escribe un programa en python para ordenar números
écris un code javascript pour un minuteur""",
"identity": """tum kaun ho
tumhe kisne banaya
quién te creó
qui es tu exactement""",
},
}
CALIBRATION = {
"english": {
"conversation": "my day was a mess honestly\njust chatting because i feel alone\nyay finally finished my project\nim nervous about tomorrow, keep me company\nthat joke was terrible lmao\nfeeling homesick tonight",
"explain": "why do leaves change colour\nexplain how a loan emi works\nwhat is machine learning basically\nhow does the immune system fight germs\nexplain what dns does\nwhy does bread rise",
"research": "what are the latest fuel prices in chennai\nhas the result for eamcet come out\ncurrent temperature in delhi right now\nany news on the new metro line\nlook up today's sensex close\nfind the latest phone launches this month",
"build": "write a function that reverses a linked list\nmake a calculator in python i can run\nbuild a countdown timer page\ncreate a hangman game\nfix the null pointer bug in my code\nwrite css for a responsive navbar",
"identity": "what exactly are you\nwho built aura\ncan you remember things about me\nare you made by google\nwhat are your limits\ndo you have emotions",
},
"tanglish": {
"conversation": "ivala chala chiraku ga undi\nedo matladali anipistundi\nproject complete ayyindi ra\nrepu gurinchi bayam ga undi\nnuvvu cheppina joke worst ra\nintlo vaallu gurthostunnaru",
"explain": "aakulu rangu enduku marutayi\nloan emi ela work avutundi\nmachine learning ante enti basically\nimmune system ela fight chestundi\ndns em chestundo cheppu\nbread enduku pongutundi",
"research": "chennai lo petrol rate ippudu enta\neamcet result vachinda\ndelhi lo ippudu temperature enta\nkotha metro line news enti\nivala sensex enta daggara close ayyindi\nee nela kotha phones evi launch ayyayi",
"build": "linked list reverse chese function rayi\npython lo run chese calculator chey\ncountdown timer page build chey\nhangman game chey\nnaa code lo null pointer bug fix chey\nresponsive navbar css rayi",
"identity": "nuvvu asalu enti\naura ni evaru build chesaru\nnaa gurinchi gurthupettukogalava\nninnu google chesinda\nnee limits enti\nneeku feelings unnaya",
},
}

def v5_rows():
    out = []
    for split, table in [("train", TRAIN), ("calibration", CALIBRATION)]:
        for language, heads in table.items():
            for intent, block in heads.items():
                out.extend(dict(split=split, language=language, intent=intent, text=t, family="v5-" + split)
                           for t in block.splitlines() if t.strip())
    return out

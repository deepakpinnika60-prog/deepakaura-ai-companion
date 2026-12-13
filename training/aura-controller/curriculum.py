"""New synthetic curriculum. Topic families are split before any fitting.
These are classification inputs, never injected into conversation prompts.
V1 test sentences remain regression-only, not an untouched benchmark.
"""
TRAIN = {
'english': {
'identity': '''Who designed this assistant
Who is the person behind AURA
Tell me about your creator
What can you help me with
Are you a human being
Were your foundation models trained by Deepak
What is AURA MAX used for
Can you describe your own limitations
Who made the assistant I am talking to
Where do your answers come from
What does AURA Live do
Is your small controller a language generator
Do you have feelings or consciousness
What is the difference between AURA and external models
Did you train yourself
What tools are actually available here
Tell me who developed AURA
Are you built by OpenAI or by someone else
How does your chat pipeline work
Describe your memory and privacy features
Who owns and develops this system
Can you send email without a connected account
What is your name and purpose
Explain what Meetings does in your app''',
'conversation': '''I just need someone to listen
Please don't turn this into a checklist
I am drained after work
My friend stopped talking to me
That answer felt too formal
Talk to me normally please
I don't want advice right now
I'm scared of disappointing my family
Can we take this slowly
I wish somebody understood me
Sorry I was rude earlier
I am proud of what I finished
That made me laugh
I feel stuck and don't know where to start
Today has been rough
Please remember I like direct replies
Actually I moved away from my old city
Don't bring up that old preference again
I feel excited and nervous at once
Thanks that helped me relax
You got my meaning wrong
I feel lonely this evening
I am not asking for a medical report
I want a little encouragement''',
'explain': '''Explain why the moon has phases
How do I decide whether to learn Python
What is a neural network in simple words
Explain how an AI router differs from a language model
What is meant by calibrated confidence
How would I design an expense tracker without implementing it
Explain this error rather than fixing code
Describe a study plan for algebra
Why can the same code return different results
Explain the concept of a hash table
How does binary search work
I want to understand not run a program
What is the logic behind compound interest
Tell me the tradeoffs of these two approaches
Explain why copying instructions is not training
What does overfitting mean
Teach me recursion with an example
How do I handle an argument with a friend
Help me understand this physics problem
Explain a basic probability calculation''',
'research': '''Find official information about the newest release
Search for sources that support this argument
I feel nervous about travel check the current visa rules
Who developed this new product according to official sources
Check whether the museum is open this weekend
Look up the most recent public health advice
Verify the latest election results
Research whether this company is legitimate
Find new sources about programming language performance
Search for recent evidence on depression treatments
Look for official information about exam deadlines
Compare the current cost of these laptops
Check yesterday's football score
Find the newest documentation for this API
Who owns this company now check online
Search for information about today's storm
Can you check if my train is cancelled today
I need recent references for this essay
Verify whether this announcement is authentic
Research the latest court decision''',
'build': '''Write unit tests for this function
Implement the solution not just the explanation
Create a working form with validation
Debug this traceback and return corrected code
Build a timer that I can actually use
Generate runnable code for an inventory app
Create a game that keeps score
Write a Python program to process this CSV
Fix the TypeScript typing problem in this snippet
Implement an accessible menu
Make a working search filter
Build a budget calculator with editable rows
Write a script that converts text files
Generate complete HTML for a portfolio
Create a playable maze game
Add tests for the provided calculation
Implement a reusable sorting function
Correct the off by one error in this loop
Create a small notes app with delete controls
Write the actual code instead of a plan'''
},
 'tanglish': {
'identity': '''Ninnu evaru tayaru chesaru
Nee creator evaru
Aura ni evaru develop chesaru
Neeku unna capabilities enti
Deepak foundation models train chesada
Nee small model answer rayagalada
Aura live ela panichestundi
Max lo em cheyagalavu
Nuvvu nijamga manishiva
Nee answers ekkadinunchi vasthayi
Ninnu OpenAI chesinda
Nee peru nee purpose cheppu
Meetings feature enduku undi
Memory privacy gurinchi cheppu
Nuvvu em cheyalevo cheppu
Nee owner developer evaru
Neeku feelings nijamga untaya
Aura pipelines gurinchi explain chey
Connections lekunda email pampagalava
Nee model nee app rendu okatena''',
'conversation': '''Naaku advice vaddu just vinu
Office nunchi vachaka baaga alasipoya
Friend naatho maatladatledu
Nee reply chala formal ga undi
Normal ga maatladu ra
Family ni disappoint chestanemo ani bhayam
Konchem mellaga maatladukundam
Nannu evaraina ardham chesukunte bagundu
Indaka rude ga maatladinanduku sorry
Nenu chesina pani meeda proud ga undi
Adi vini navvochindi
Ekkada start cheyalo teliyatledu
Ivala roju assalu baledu
Direct replies ishtam gurthupettuko
Actually naa old city nunchi move ayya
Aa old preference malli cheppaku
Excited ga nervous ga rendu unnayi
Thanks konchem relief vachindi
Naa meaning tappuga teesukunnav
Ee evening lonely ga undi
Medical report adagaledu ra
Konchem dhairyam cheppu
Naku kopam vastundi kani maatladali
Chinna reply chaalu bro''',
'explain': '''Moon phases enduku untayo cheppu
Python nerchukovala leda ela decide cheyali
Neural network simple ga ardham ayye la cheppu
AI router model madhya difference enti
Confidence calibration ante enti
Expense tracker design ela cheyali code rayaku
Ee error explain chey fix cheyyaku
Algebra study plan cheppu
Same code different result enduku isthundi
Hash table concept nerpinchu
Binary search logic ela untundi
Program run cheyyoddu ardham chesukovali
Compound interest calculation logic enti
Ee rendu approaches tradeoffs cheppu
Instructions training enduku kaadu
Overfitting ante emiti
Recursion example tho nerpinchu
Friend tho argument ela handle cheyali
Ee physics problem ardham ayye la cheppu
Probability calculation explain chey''',
'research': '''Newest release official info vethuku
Ee argument ki sources search chey
Travel tension undi latest visa rules check chey
Ee kotha product evaru chesaro official sources choodu
Museum weekend open untunda online check chey
Recent public health advice vethiki cheppu
Latest election results verify chey
Ee company genuine aa research chey
Programming performance recent sources vethuku
Depression treatment latest evidence search chey
Exam deadlines official ga check chey
Ee laptops current prices compare chey
Ninna football score online lo choodu
Ee API newest docs vethuku
Ee company owner ippudu evaro online check chey
Ivalla storm gurinchi latest news choodu
Naa train cancelled aa official ga check chey
Ee essay ki recent references kavali
Ee announcement nijama verify chey
Latest court decision research chey''',
'build': '''Ee function ki unit tests rayi
Explanation kaadu actual solution implement chey
Validation tho working form create chey
Traceback debug chesi corrected code ivvu
Nenu use chese timer build chey
Inventory app runnable code rayi
Score track chese game tayaru chey
CSV process chese python program rayi
Ee snippet TypeScript type problem fix chey
Accessible menu implement chey
Working search filter tayaru chey
Editable rows tho budget calculator build chey
Text files convert chese script rayi
Portfolio complete HTML generate chey
Playable maze game create chey
Ee calculation ki tests add chey
Reusable sorting function implement chey
Loop lo off by one error sarichey
Delete controls tho notes app create chey
Plan vaddu actual code ivvu'''
}}
# Independently authored validation families: biography, wellbeing, ecology,
# schedules and utilities. None are variants of new test-family sentences.
VALIDATION = [
('english','identity','Who put AURA together and what are its limits'),
('english','identity','Tell me whether your creator trained the hosted engines'),
('english','identity','What can this assistant actually do for me'),
('tanglish','identity','Aura creator gurinchi nee capabilities gurinchi cheppu'),
('tanglish','identity','Nee foundation model ni Deepak nerpinchada'),
('tanglish','identity','Nee own tools limitations enti cheppu'),
('english','conversation','I need to vent about a difficult shift'),
('english','conversation','Please listen without telling me what to do'),
('english','conversation','I am happy that my project finally worked'),
('tanglish','conversation','Oka kashtamaina roju gurinchi maatladali'),
('tanglish','conversation','Advice ivvakunda naa maata vinu'),
('tanglish','conversation','Project work ayinanduku happy ga undi'),
('english','explain','Explain how ecosystems maintain balance'),
('tanglish','explain','Ecosystem balance ela untundo explain chey'),
('english','research','Check this week\'s official bus schedule'),
('tanglish','research','Ee week bus schedule official ga check chey'),
('english','research','I am sad about missing the festival find its new dates'),
('tanglish','research','Festival miss ayinanduku baadha next dates online choodu'),
('english','build','Write a working random password generator'),
('tanglish','build','Working random password generator code ivvu'),
]
TEST = [
('english','identity','Who is responsible for building the AURA system'),
('english','identity','Are the companies behind your hosted models your creators'),
('english','identity','Do you claim to have trained a ChatGPT sized model'),
('english','identity','What distinguishes your app from the engines it calls'),
('tanglish','identity','Aura system venakala developer evarunnaru'),
('tanglish','identity','Hosted models companies nee app ni build chesaya'),
('tanglish','identity','ChatGPT antha model train chesavani antunnava'),
('tanglish','identity','Nee app external engines tho difference enti'),
('english','conversation','I am upset after a disagreement with my sister'),
('english','conversation','I only wanted a friendly response not a list'),
('english','conversation','Can you just sit with me while I feel this'),
('english','conversation','I finally got good news and wanted to share it'),
('tanglish','conversation','Sister tho godava ayindi baadha ga undi'),
('tanglish','conversation','Friendly reply adiga list kaadu'),
('tanglish','conversation','Ee feeling unnappudu naatho konchem undava'),
('tanglish','conversation','Good news vachindi neetho share cheyalanipinchindi'),
('english','explain','Why does bread rise when yeast is added'),
('english','explain','Explain how encryption protects a message'),
('tanglish','explain','Yeast valla bread enduku peruguthundi cheppu'),
('tanglish','explain','Encryption message ni ela protect chestundi'),
('english','research','Find the latest official data about water shortages'),
('english','research','Look up the current ticket cost for this concert'),
('english','research','I feel worried about flooding find fresh warnings'),
('english','research','Who founded this startup check recent company records'),
('tanglish','research','Water shortages latest official data vethuku'),
('tanglish','research','Ee concert ticket cost ippudu entha online choodu'),
('tanglish','research','Flood gurinchi worry ga undi fresh warnings vethuku'),
('tanglish','research','Ee startup founder evaro company records check chey'),
('english','build','Implement a working dice roller with a history'),
('english','build','Repair the bug in this queue implementation'),
('tanglish','build','History tho working dice roller implement chey'),
('tanglish','build','Ee queue implementation bug sarichey'),
]

def curriculum_rows():
    result=[]
    for language, heads in TRAIN.items():
        for intent, lines in heads.items():
            result.extend(dict(split='train', language=language, intent=intent, text=t, family='curriculum-train') for t in lines.splitlines())
    for split, examples in [('validation',VALIDATION),('test',TEST)]:
        result.extend(dict(split=split, language=l, intent=i, text=t, family='curriculum-'+split) for l,i,t in examples)
    return result

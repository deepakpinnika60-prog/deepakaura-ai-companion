"""V3 topic-group curriculum; synthetic, not a human-reviewed benchmark.

Every topic and its English/Roman-Telugu variants stay in one split. Previous
published test sets are historical regressions, never advertised as unseen.
No examples are selected by observing model failures or test predictions.
"""
TOPICS = {
    "train": ["a promotion", "a family visit", "a missed bus", "a long shift", "an exam", "a friendship", "a move", "a holiday", "a presentation", "a new hobby", "a difficult conversation", "a celebration"],
    "selection": ["a rehearsal", "a reunion", "a first lesson", "a postponed trip"],
    "calibration": ["a driving lesson", "a wedding invitation", "a cancelled picnic", "a school reunion", "a pet adoption", "a late delivery", "a sports practice", "a farewell"],
    "test": ["a pottery class", "a choir audition", "a gardening project", "a charity event", "a broken bicycle", "a lost notebook", "a team transfer", "a neighbourhood meeting"],
}
STEM = {
    "train": {
        "conversation": [("I want to talk about {topic}, just listen", "{topic} gurinchi maatladali just vinu"), ("I feel mixed emotions about {topic}", "{topic} gurinchi mixed feelings unnayi"), ("Please keep me company after {topic}, no advice", "{topic} tarvata naatho undu advice vaddu")],
        "explain": [("Explain how to prepare for {topic}, no web needed", "{topic} ki ela prepare avvalo explain chey web vaddu"), ("Help me understand the planning behind {topic}", "{topic} planning logic ardham ayye la cheppu"), ("Discuss options for {topic}; do not implement anything", "{topic} options cheppu emi implement cheyyaku")],
        "research": [("Find the current official guidance for {topic}", "{topic} latest official guidance vethuku"), ("I am anxious about {topic}; check recent sources", "{topic} tension ga undi recent sources check chey"), ("Verify this announcement about {topic} online", "{topic} announcement nijamo online verify chey")],
        "build": [("Write a working checklist app for {topic}", "{topic} working checklist app code rayi"), ("Implement a reminder program for {topic} with tests", "{topic} reminder program tests tho implement chey"), ("Fix the supplied scheduling code for {topic}", "{topic} supplied scheduling code fix chey")],
        "identity": [("Can AURA help with {topic}, and what are your limits", "{topic} lo AURA help chestunda nee limits enti"), ("Which of your features could support {topic}", "{topic} ki nee features evi help chestayi"), ("What can you actually do for {topic} without connected apps", "{topic} ki connected apps lekunda nuvvu em cheyagalavu")],
    },
    "selection": {
        "conversation": [("After {topic} I need a friendly chat, not solutions", "{topic} tarvata friendly ga maatladu solutions vaddu")],
        "explain": [("Walk me through the idea of organizing {topic}", "{topic} organize chese idea vivarinchu")],
        "research": [("Check reliable websites for updated information on {topic}", "{topic} updated info reliable websites lo check chey")],
        "build": [("Create runnable code to track expenses for {topic}", "{topic} expenses track chese runnable code create chey")],
        "identity": [("Describe your capabilities for {topic}, not outside news", "{topic} ki nee capabilities cheppu outside news kaadu")],
    },
    "calibration": {
        "conversation": [("I feel overwhelmed after {topic}; can we talk without advice", "{topic} tarvata overwhelm ga undi advice lekunda maatladathava")],
        "explain": [("Teach me the tradeoffs in planning {topic}, just explain", "{topic} planning tradeoffs nerpinchu just explain chey")],
        "research": [("I am worried about {topic}; look up today's official updates", "{topic} worry ga undi ivala official updates online choodu")],
        "build": [("Generate a usable budget tracker for {topic} with editable entries", "{topic} editable entries tho usable budget tracker code ivvu")],
        "identity": [("What does AURA offer for {topic} and who built this assistant", "{topic} ki AURA em offer chestundi ee assistant evaru chesaru")],
    },
    "test": {
        "conversation": [("{topic} left me feeling emotional. Stay with me, don't make a plan", "{topic} valla emotional ga unna naatho undu plan cheyyaku")],
        "explain": [("What should I consider for {topic}? I want an explanation, not an application", "{topic} ki em consider cheyali explanation kavali application kaadu")],
        "research": [("Get fresh primary-source evidence about {topic}, even though I feel nervous", "{topic} nervous ga unna fresh primary sources evidence techuko")],
        "build": [("Return executable code for managing {topic}, rather than steps", "{topic} manage chese executable code ivvu steps kaadu")],
        "identity": [("For {topic}, tell me about your own tools and your developer, not another company", "{topic} ki nee own tools nee developer gurinchi cheppu vere company kaadu")],
    },
}


def scenario_rows():
    result = []
    for split, topics in TOPICS.items():
        for intent, stems in STEM[split].items():
            for topic in topics:
                # A topic spans all intents/languages but never crosses a split.
                for pair in stems:
                    for language, template in zip(["english", "tanglish"], pair):
                        result.append(dict(split=split, language=language, intent=intent,
                                           text=template.format(topic=topic), family="scenario:" + topic))
    return result
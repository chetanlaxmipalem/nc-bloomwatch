"""Builds the learn/ pages. Edit content.py or the text below, then: python3 learn/build.py"""
import csv
from html import escape as e
from pathlib import Path
from content import BIO, ENV
HERE = Path(__file__).parent

def spread_answers(rows, qi):
    """Move the right answers around so they aren't mostly in one spot. Same order every build."""
    turn = 0
    for row in rows:
        new = []
        for lvl, q, opts, a, why in row[qi]:
            want = (0, 2, 1, 3, 1, 3, 0, 2)[turn % 8]; turn += 1
            rest = opts[:a] + opts[a+1:]
            new.append((lvl, q, rest[:want] + [opts[a]] + rest[want:], want, why))
        row[qi][:] = new
spread_answers(BIO, 5)
spread_answers(ENV, 4)
NAV = [("index","All lessons"),("biology","Biology"),("envirothon","Envirothon"),("robotics","Robotics"),("research","Research")]
LEVEL = {1:"Level 1: recall",2:"Level 2: apply",3:"Level 3: reason"}
BLANK = '<div class="lines"></div>'

def page(name, title, eyebrow, lede, body, script=True):
    nav = "".join(f'<a href="{n}.html"{" aria-current=page" if n==name else ""}>{t}</a>' for n,t in NAV)
    (HERE/f"{name}.html").write_text(f'''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{e(title)} | NC BloomWatch lessons</title>
  <meta name="description" content="{e(lede)}">
  <meta name="theme-color" content="#0e3446">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,500..900&family=Public+Sans:ital,wght@0,400;0,600;0,700;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../assets/css/styles.css">
  <link rel="stylesheet" href="../envirothon/lesson.css">
  <link rel="stylesheet" href="learn.css">
</head>
<body>
  <a class="skip-link" href="#main">Skip to lesson</a>
  <header class="site-header"><div class="wrap header-row lesson-header"><a class="brand" href="../index.html">NC BloomWatch</a><nav aria-label="Lessons">{nav}</nav></div></header>
  <main id="main">
    <section class="lesson-hero"><div class="wrap"><p class="eyebrow">{e(eyebrow)}</p><h1>{e(title)}</h1><p class="lesson-lede">{e(lede)}</p></div></section>
    <section class="band lesson-band"><div class="wrap">{body}
      <p class="fine">Built with AI help and checked by automated tests. A teacher or coach should review it before it is used in class.</p>
    </div></section>
  </main>
  <footer class="site-footer"><div class="wrap"><p>NC BloomWatch · <a href="index.html">All lessons</a> · <a href="../index.html">Live map</a></p></div></footer>
  {'<script type="module" src="learn.js"></script>' if script else ''}
</body>
</html>
''')

def questions(key, qs):
    out = ""
    for i,(lvl,q,opts,a,why) in enumerate(qs):
        o = "".join(f'<label><input type="radio" name="{key}{i}" value="{j}"> {e(t)}</label>' for j,t in enumerate(opts))
        out += f'<fieldset class="q" data-a="{a}" data-why="{e(why)}"><legend>{e(q)}</legend><span class="lvl">{LEVEL[lvl]}</span>{o}<p class="fb" aria-live="polite"></p></fieldset>'
    return out

def key(groups):
    rows = "".join(f"<li><strong>{e(t)}:</strong> " + "; ".join(f"{n}. {e(o[a])}" for n,(_,_,o,a,_) in enumerate(qs,1)) + "</li>" for t,qs in groups)
    return f'<div class="answers"><h2>Answer key</h2><ul>{rows}</ul></div>'

def table(head, rows):
    h = "".join(f'<th scope="col">{x}</th>' for x in head)
    b = "".join("<tr>" + f'<th scope="row">{r[0]}</th>' + "".join(f"<td>{x}</td>" for x in r[1:]) + "</tr>" for r in rows)
    return f'<div class="table-scroll"><table class="lesson-table"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>'

def ul(items, tag="ul"): return f"<{tag}>" + "".join(f"<li>{x}</li>" for x in items) + f"</{tag}>"
def mod(id, title, inner, std=""): return f'<section class="module" id="{id}"><h2>{title}</h2>{f"<p class=std>{std}</p>" if std else ""}{inner}</section>'
PRINT = '<p class="no-print"><button class="btn btn-dark" data-print>Print as a worksheet with answer key</button></p>'

# ---- biology
EXTRA = {
"dna": '<div class="panel no-print"><h3>Try it: change one letter</h3><label class="field">DNA template codon <input id="codon" value="CTC" maxlength="3" size="4"></label><p id="dna-out" aria-live="polite"></p><p>CTC is the normal hemoglobin codon. Change it to CAC to see the sickle cell mutation, then try CTT.</p></div>',
"enzymes": '<div class="panel no-print"><h3>Try it: heat the enzyme</h3><label class="field">Temperature <input id="temp" type="range" min="0" max="80" value="37"></label><p id="temp-out" aria-live="polite"></p></div>'}
body = '<ul class="toc">' + "".join(f'<li><a href="#{k}">{t}</a></li>' for k,t,*_ in BIO) + "</ul>" + PRINT
for k,t,std,idea,analogy,qs in BIO:
    body += mod(k, t, f'<p>{e(idea)}</p><p class="lesson-callout"><strong>Picture it:</strong> {e(analogy)}</p>{EXTRA.get(k,"")}{questions(k,qs)}', "NC Biology standard: "+std)
body += mod("plan","Teach it in 30 minutes", table(["Time","Do this"],[
 ("0–4 min","Ask the module's three questions with no help. Count correct answers for the group."),
 ("4–12 min","Explain the main idea using the analogy. Have students make their own analogy."),
 ("12–22 min","Students draw the process and explain it to a partner."),
 ("22–27 min","Ask the same three questions again, then talk through the misses."),
 ("27–30 min","Write one thing to change next time.")]) +
 '<p>Record group averages only. Never write student names. <a href="files/lesson-checks.csv" download>Download the blank results sheet</a>.</p>')
body += key([(t,qs) for _,t,_,_,_,qs in BIO])
page("biology","Biology toolkit","For Bio Buddies sessions","Nine short lessons, each with a picture in words, three levels of questions and a before-and-after check.",body)

# ---- envirothon
body = '<ul class="toc">' + "".join(f'<li><a href="#{k}">{t}</a></li>' for k,t,*_ in ENV) + '<li><a href="#mock">Mock competition</a></li><li><a href="#roles">Team roles</a></li><li><a href="#recruit">Recruiting</a></li></ul>' + PRINT
for k,t,facts,act,qs in ENV:
    link = '<p><a href="../envirothon/index.html">Open the full aquatic ecology lesson</a></p>' if k=="aquatics" else ""
    body += mod(k, t, ul([e(f) for f in facts]) + f'<p class="lesson-callout"><strong>Do it:</strong> {e(act)}</p>{link}{questions(k,qs)}')
body += mod("mock","Mock competition (90 minutes)", table(["Time","Round","How to score"],[
 ("0–50 min","Five stations, 10 minutes each. Use the three questions above plus one hands-on ID task.","1 point per question, 2 for the ID task"),
 ("50–70 min","Plan a talk: how can a small farm improve soil health on a tight budget?","No points"),
 ("70–80 min","Give the talk. Every member speaks.","0–5 each for science, cost, clarity and teamwork"),
 ("80–90 min","Go over misses. Pick the two weakest topics for next week.","Record the scores")]))
body += mod("roles","Roles for a team of 4 or 5","<p>Everyone studies everything. Each lead goes deeper and teaches the others.</p>" + table(["Lead","Also covers"],[
 ("Soils","Current issue research"),("Forestry","Tree ID cards"),("Wildlife","Skull and track cards"),("Aquatics","Water data and practice scores"),("Fifth member, if you have one","Leads the oral presentation")]))
body += mod("recruit","Recruiting and leading", ul(["Ask biology and environmental science teachers to share a two-sentence invite.","Invite people to one practice, not a whole season.","Give each new member a lead topic in their first week.","Send the plan the night before and the scores the day after.","Rotate who teaches, so the captain isn't doing all the talking."]) +
 '<p>Official study material: <a href="https://sites.google.com/site/envirothonnc/study-resources/high-school">NC Envirothon high school resources</a>. Test questions come from there, so use this page as practice only.</p>')
body += key([(t,qs) for _,t,_,_,qs in ENV])
page("envirothon","Envirothon study guides","All five subjects","Short guides, original practice questions, a mock competition and team roles. This is a study aid, not official Envirothon material.",body)

# ---- robotics
grid = "".join(f'<line x1="50" x2="590" y1="{230-i*5.2}" y2="{230-i*5.2}" stroke="#dbe4e1"/><text x="42" y="{234-i*5.2}" font-size="13" text-anchor="end" fill="#4f6168">{i}</text>' for i in (0,12,24,36))
grid += "".join(f'<text x="{50+i*135}" y="252" font-size="13" text-anchor="middle" fill="#4f6168">{i} s</text>' for i in range(5))
SIM = f'''<svg class="sim" viewBox="0 0 610 262" role="img" aria-label="Distance over time for a simulated robot driving to 24 inches">{grid}<line x1="50" x2="590" y1="105.2" y2="105.2" stroke="#c4591a" stroke-dasharray="6 5"/><text x="588" y="99" font-size="13" text-anchor="end" fill="#8e481b">target 24 in</text><polyline id="sim-line" fill="none" stroke="#2b7a8c" stroke-width="3" points=""/></svg>'''
LOOP = '''<svg class="sim" viewBox="0 0 640 150" role="img" aria-label="Feedback loop: target, controller, motors, sensor, then back to the controller"><defs><marker id="a" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M0 0L9 4L0 8z" fill="#0e3446"/></marker></defs><g fill="#eef3f1" stroke="#2b7a8c"><rect x="10" y="25" width="110" height="46" rx="5"/><rect x="180" y="25" width="120" height="46" rx="5"/><rect x="360" y="25" width="110" height="46" rx="5"/><rect x="520" y="25" width="110" height="46" rx="5"/></g><g font-size="16" text-anchor="middle" fill="#0e3446"><text x="65" y="53">Target</text><text x="240" y="53">PID math</text><text x="415" y="53">Motors</text><text x="575" y="53">Sensor</text><text x="408" y="132">how far off are we now?</text></g><g stroke="#0e3446" fill="none" stroke-width="2" marker-end="url(#a)"><path d="M120 48H178"/><path d="M300 48H358"/><path d="M470 48H518"/><path d="M575 71V110H240V73"/></g></svg>'''
ODO = '''<svg class="sim" viewBox="0 0 420 240" style="max-width:26rem" role="img" aria-label="A drive of distance d at heading theta splits into d sine theta across and d cosine theta up"><g stroke="#0e3446" fill="none" stroke-width="2"><path d="M60 205H360"/><path d="M60 205V20"/></g><path d="M60 205L280 65" stroke="#2b7a8c" stroke-width="4"/><path d="M280 65V205M280 65H60" stroke="#c4591a" stroke-dasharray="6 5" fill="none"/><path d="M60 145A60 60 0 0 1 111 173" stroke="#0e3446" fill="none"/><g font-size="16" fill="#0e3446"><text x="180" y="120">d</text><text x="80" y="140">θ</text><text x="140" y="228">x = d · sin θ</text><text x="290" y="135">y = d · cos θ</text></g></svg>'''
def slider(i,l,v,m,s): return f'<label class="field">{l} <input id="{i}" type="range" min="0" max="{m}" step="{s}" value="{v}"> <span id="{i}-v"></span></label>'
def num(i,l,v): return f'<label class="field">{l} <input id="{i}" inputmode="decimal" size="6" value="{v}"></label>'
body = '<ul class="toc"><li><a href="#pid">PID</a></li><li><a href="#odometry">Odometry</a></li><li><a href="#test">Test your robot</a></li><li><a href="#iq">Beginner course</a></li><li><a href="#notebook">Notebook</a></li><li><a href="#workshop">5-day workshop</a></li></ul>'
body += mod("pid","PID: stop where you meant to", LOOP + ul(["<strong>P</strong> pushes harder when you're far away. Too much and you overshoot.","<strong>I</strong> adds up small leftover error over time. Use very little.","<strong>D</strong> brakes when you're closing in fast. It cuts overshoot."]) +
 "<p>power = kP × error + kI × (sum of error) + kD × (change in error)</p>" + slider("kp","kP",8,20,.5)+slider("ki","kI",0,5,.1)+slider("kd","kD",0,2,.05) + SIM + '<p id="sim-out" aria-live="polite"></p><p class="fine">This is a made-up robot for learning. It is not data from a real robot, and these numbers won\'t transfer to yours.</p>')
body += mod("odometry","Odometry: know where you are", ODO + "<p>Distance = wheel turns × π × wheel diameter. The inertial sensor gives the heading. Repeat this every few milliseconds and the robot tracks its position.</p>" + num("turns","Wheel turns","2")+num("diam","Wheel diameter (in)","2.75")+num("head","Heading (degrees)","30") + '<p id="odo-out" aria-live="polite"></p>' +
 table(["Sensor","Best for","Watch out for"],[("Motor encoder","Quick distance","Wheels slip and it can't tell"),("Tracking wheel","Better distance","Must stay pressed to the floor"),("Inertial","Heading","Needs to sit still while calibrating, and can drift"),("Distance","Resetting position off a wall","Angled or odd surfaces")]))
body += mod("test","Test your robot", ul(["Change one thing at a time.","Run the same routine at least 10 times from the same start mark.","Measure with a tape measure, not the robot's own reading.","Write down bad runs too."]) +
 num("target","Target distance","24") + '<label class="field">Measured distances <textarea id="trials" rows="2" cols="40" placeholder="Your real measurements, separated by commas"></textarea></label><button class="btn btn-dark" id="calc">Calculate</button><p id="stats" aria-live="polite"></p><p><strong>Average miss</strong> is accuracy. <strong>Spread</strong> is consistency. A robot with a small spread but a big miss is easy to fix: adjust the target.</p><p><a href="files/robot-trials.csv" download>Download the blank test log</a></p>')
body += mod("iq","Beginner course for VEX IQ","<p>Six sessions of 60 minutes. Students build, and the mentor asks questions.</p>" + table(["Session","Goal","Exercise","They've got it when"],[
 ("1","Parts and safety","Build a frame that survives a gentle shake","They can name beams, pins, shafts and motors"),
 ("2","Gears","Build one fast and one strong gear pair","They can say which to use for lifting"),
 ("3","Drivetrain","Drive straight for one meter, three times","All three stops land close together"),
 ("4","First code","Drive a square with a loop","They fix one bug without help"),
 ("5","Sensors","Stop before touching a wall","It works from two different starts"),
 ("6","Challenge","Score one object in 30 seconds","They explain one design change and why")]) + '<p><a href="files/mentoring-log.csv" download>Download the mentoring log</a>. Record group counts, not student names.</p>')
body += mod("notebook","Engineering notebook page", "".join(f"<p><strong>{x}</strong></p>{BLANK*2}" for x in ["Date and problem","Ideas we considered (at least two)","What we chose and why","Test and real results","What we'll change next"]) + '<p class="no-print"><button class="btn btn-dark" data-print>Print</button></p>')
body += mod("workshop","5-day summer workshop","<div class='lesson-callout'><strong>What the first workshop covered:</strong> VEX parts, basic Python and coding an autonomous routine. Students got a drivetrain to follow a path.</div><p>The plan below is a proposed version for next time, 10 AM to 1 PM each day. It has not been taught yet.</p>" + table(["Day","10:00–11:00","11:00–12:00","12:15–1:00"],[
 ("1","Parts, tools and safety","Build a drivetrain","Challenge: straightest drive"),
 ("2","Python: variables and loops","Drive a square","Challenge: smallest gap at the finish"),
 ("3","Functions and if statements","Stop with a sensor","Challenge: closest stop without touching"),
 ("4","Plan a path on paper","Code and test the path","Log 5 runs and improve one thing"),
 ("5","Fix and rehearse","Final runs","Demo for families: goal, bug, fix, live run")]) + '<p><a href="files/python_practice.py" download>Download five Python exercises with answers</a></p>')
page("robotics","Robotics lessons","For mentoring and summer workshops","Learn PID and odometry with a simulator, test a real robot, and teach beginners from a ready plan.",body)

# ---- research
with (HERE.parent / "research/data/plankton_comparison.csv").open(encoding="utf-8", newline="") as stream:
    comparison = list(csv.DictReader(stream))
sides = {"0208458892": "west", "0208458893": "east", "PAS0123A": "PAS0123A"}
def label(row):
    return e(row["sample_date"] + " · " + sides[row["station_id"]])
def cells(row, *keys):
    return [e(row[k]) if row[k] else "—" for k in keys]
misses = [row for row in comparison if row["outcome"] == "miss"]
composition = [row for row in comparison if row["deq_station"]]
def src(items): return ul([f'<a href="{u}">{t}</a>: {n}' for u,t,n in items])
def prop(rows): return table(["Section","Prompt","Your answer"],[(a,b,"&nbsp;") for a,b in rows])
body = '<ul class="toc"><li><a href="#misses">Five misses</a></li><li><a href="#composition">Which algae?</a></li><li><a href="#journal">Research journal</a></li><li><a href="#nano">Nanomedicine</a></li><li><a href="#pfas">PFAS and biochar</a></li></ul>'
body += mod("misses", "Why did BloomWatch miss five high readings?",
    "<p>At Lake Mattamuskeet, we tested nine station observations across six dates. Seven had chlorophyll-a above 40 µg/L. The model flagged two, both on October 19, 2016. The five misses below span four dates.</p>"
    "<p>The model used the previous day’s mean water temperature and median pH, plus rain over the previous seven days. The lab measured chlorophyll on the sample date. A score of 55 triggers a flag.</p>" +
    table(["Sample", "Chlorophyll (µg/L)", "Prior °C", "Prior pH", "Rain (mm)", "Score", "Max rain score"],
          [[label(r), *cells(r, "holdout_chla_ug_l", "prior_day_mean_c", "prior_day_ph", "rain7_mm", "score", "score_with_max_rain")] for r in misses]) +
    "<h3>Could more rain have changed the answer?</h3>"
    "<p>The last column gives rain its full 15 points while keeping water temperature and pH fixed. Even then, the highest of these five scores is 38. On May 24, rain had already reached its maximum contribution.</p>"
    "<details><summary>Why can’t this three-input model reach 55 in those conditions?</summary>"
    "<p>Below 20 °C, temperature contributes less than 12 points. At pH 8 or lower the pH term gives zero. Rain contributes at most 15. With only these three inputs, even 27 out of 70 gives about 39 out of 100. Other sensor combinations can behave differently.</p></details>"
    "<p>Changing the cutoff to fit these same examples would tell us little about new dates. The live scoring rule stays unchanged.</p>")
body += mod("composition", "Which algae were there?",
    "<p>Did a different community of algae account for the high readings in cold water? To check, we looked for microscope observations at the same station on the same date. <strong>None of the five misses matched the three NC DEQ records below.</strong> All three are from 2017. The misses were in 2016.</p>"
    "<p>Density counts units. Biovolume measures how much space they occupy. The two percentages show the cyanobacterial share of each total. A dash means no matching measurement in these sources.</p>" +
    table(["Sample", "Cyanobacteria by density", "By biovolume", "Same-day °C", "Chlorophyll (µg/L)"],
          [[label(r), e(r["cyanobacteria_density_pct"])+"%", e(r["cyanobacteria_biovolume_pct"])+"%",
            *cells(r, "sample_day_usgs_mean_c", "deq_photic_chla_ug_l")] for r in composition]) +
    "<p>July 25 at the west station is the one match for both temperature and chlorophyll. The temperature is a daily mean. The chlorophyll value comes from the sunlit zone of the lake. These measurements provide context and stay separate from the original test.</p>"
    "<details><summary>Why leave the east station blank if DEQ reports 210 µg/L?</summary>"
    "<p>The chemistry sample was taken July 25. The east station’s algae count was taken July 26. Pairing them would assume nothing changed overnight. In May, the dates agree but the stations differ.</p></details>"
    "<h3>Can two different groups both lead?</h3>"
    "<p>On July 25, <i>Aphanizomenon</i> led by count (54%), while <i>Cylindrospermopsis</i> led by volume (81%). These names identify genera, a broader category than species. Chlorophyll alone cannot identify either genus or tell us whether toxins were present.</p>"
    "<p class='lesson-callout'><strong>Try this with your team.</strong> Choose a missed sample. What record would you need from that station to compare it with an October hit? Decide whether you would compare counts or volume, and explain why.</p>"
    "<p><a href='../research/data/plankton_comparison.csv' download>Download the comparison (CSV)</a> · "
    "<a href='https://files.nc.gov/ncdeq/Water%20Quality/Environmental%20Sciences/Reports/TarPam_17.pdf#page=10'>NC DEQ tables 2–4</a> · "
    "<a href='https://github.com/chetanlaxmipalem/nc-bloomwatch/blob/main/research/README.md#phytoplankton-comparison'>Methods and sources</a></p>")
body += mod("journal","Research journal: score one sample by hand","<p>Use the April 13 sample: water 15.2 °C, pH 7.3, rain 22.6 mm. Do each step on paper, then open the check.</p>" + ul([
 "Temperature part: from 15 to 20 °C it rises from 0 to 0.4. Find the value at 15.2, then multiply by 30.",
 "Algae part: pH counts from 8.0 up to 9.0. What does 7.3 give? Multiply by 25.",
 "Rain part: divide by 40, with a maximum of 1. Multiply by 15.",
 "Add the three, divide by 70 (the weights you could use), and multiply by 100."],"ol") +
 "<details><summary>Check your work</summary><p>0.016 × 30 = 0.48. Algae gives 0. 0.565 × 15 = 8.475. The total is 8.955, and 8.955 ÷ 70 × 100 = 12.8, which rounds to 13.</p></details><p>Now do May 24 without the check. You should land on the score in the table.</p>" +
 "".join(f"<p><strong>{x}</strong></p>{BLANK*3}" for x in ["My calculation","Why I think this sample was missed","One other explanation I can't rule out","What data I would collect next, and why","What AI helped with, and what I did myself"]) + '<p class="no-print"><button class="btn btn-dark" data-print>Print</button></p>')
body += mod("nano","Nanomedicine: where do the particles go?","<p>Nanoparticles can carry a drug to a tumor, but most of the dose ends up somewhere else.</p><h3>Read these</h3>" + src([
 ("https://www.nature.com/articles/natrevmats201614","Wilhelm et al., 2016","a review of a decade of studies. The median dose reaching a solid tumor was 0.7%. Read the abstract and figures first."),
 ("https://pmc.ncbi.nlm.nih.gov/articles/PMC8996837/","Review on nanoparticle clearance","how blood proteins tag particles and the liver and spleen remove them."),
 ("https://www.nature.com/articles/s44222-024-00154-9","Nguyen et al., 2024","a newer look at the problem. Compare what changed since 2016."),
 ("https://pmc.ncbi.nlm.nih.gov/articles/PMC5461891/","Mouse models review","why results in mice may not carry over to people.")]) +
 "<h3>Gaps worth asking about</h3>" + ul(["Do studies measure dose the same way?","How well do mouse tumors predict human tumors?","Which matters more: size, coating or tumor type?"]) + "<h3>Plan your review</h3>" + prop([
 ("Question","One question that published papers can answer"),("Search","Which database, which words, what date?"),("Include or skip","Rules you set before reading"),("Table","For each paper: particle, size, animal, dose reaching the tumor"),("Limits","What could make your comparison unfair?")]))
body += mod("pfas","PFAS: could plant char help?","<p>These are three different materials, and mixing them up would sink the project.</p>" + table(["Material","How it's made","What to know"],[
 ("Burned plants (ash)","Burned in open air","Most of the carbon is gone. It's mainly minerals."),("Biochar","Heated with little oxygen","Carbon stays and forms pores. Results depend on plant and temperature."),("Activated carbon","Carbon treated to open many more pores","The standard material to compare against.")]) + "<h3>Read these</h3>" + src([
 ("https://link.springer.com/article/10.1007/s42773-025-00436-4","Biochar properties and PFAS, 2025","tested 24 biochars and modeled which properties predict removal. The closest match for a machine learning angle."),
 ("https://pubmed.ncbi.nlm.nih.gov/38643842/","Biochar and PFAS review","a good place to learn the mechanisms."),
 ("https://link.springer.com/article/10.1007/s42773-024-00410-6","Biochar review, 2024","compare its conclusions with the review above."),
 ("https://par.nsf.gov/biblio/10292330","Reed-straw biochar study","worked on short-chain PFAS, but dissolved organic matter in the water got in the way.")]) +
 '<p class="lesson-callout"><strong>Gap:</strong> our search found no study testing kudzu biochar on PFAS. That may be a real gap or a missed paper, so check a library database before claiming it.</p><h3>Controls a lab would need</h3>' + ul(["PFAS water with no char","Clean water with char","Activated carbon for comparison","The same container with nothing in it, since PFAS sticks to some surfaces","At least three repeats of each"]) +
 "<p><strong>Where machine learning fits:</strong> predicting removal from published biochar properties. It needs a table of real published results first, and it can't replace a lab test.</p><h3>Plan your proposal</h3>" + prop([
 ("Question","Which property best predicts removal of one named PFAS?"),("Data","Which papers report both properties and removal?"),("Model","What simple baseline must it beat?"),("Test","Which papers will you hold out?"),("Mentor","Who will review it and supervise any lab work?")]) +
 "<p><strong>Safety:</strong> do not make biochar or handle PFAS at home. This is a reading and data project unless a supervised lab takes it on.</p>")
page("research","Research guides","For independent projects","Explore a model’s blind spot and compare lake samples with records of the algae present.",body)

# ---- index
cards = [("biology","Biology toolkit","Nine lessons and 27 questions tied to NC standards."),("envirothon","Envirothon study guides","All five subjects, a mock competition and team roles."),("robotics","Robotics lessons","PID simulator, test log, beginner course and workshop plan."),("research","Research guides","BloomWatch journal, nanomedicine and PFAS sources.")]
page("index","Lessons","Free to use and print","Short lessons for tutoring, Envirothon practice and robotics mentoring.",'<div class="cards">' + "".join(f'<div class="panel"><h2><a href="{a}.html">{b}</a></h2><p>{c}</p></div>' for a,b,c in cards) + '</div><h2 class="secondary-head">Edit these pages</h2><p>Lesson text is in <code>learn/content.py</code>. Run <code>python3 learn/build.py</code> to rebuild.</p>',False)

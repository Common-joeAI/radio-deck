'use strict';
// Original host copy for shows without an API key. Pick an angle from the
// reporting, never use listener comments or headlines as the host's opinion.
const angles={
  serious:[
    'Some stories deserve a little less volume and a lot more follow-up.',
    'What question should reporters keep asking after the cameras leave?',
    'I know this is the part where I usually have a smart remark. I’m going to pass. What I want is a follow-up. Who promised to do what, and when do we get to check? I’d trade the whole panel of talking heads for one reporter coming back with that answer.'
  ],
  apology:[
    'I’m all for artificial intelligence. Can we get a preview release of good judgment?',
    'When somebody in charge of this technology apologizes, what would actually earn your trust back?',
    'Here’s the AI feature I’d pay for. Right before you hit Send, a little box pops up and says, “Joe, go eat a sandwich. Read this again in twenty minutes.” I’d put it on my phone first. Then I’d offer the enterprise edition to the folks running the place.'
  ],
  security:[
    'I love how my password needs a capital letter, a symbol and a character arc.',
    'If a company wants more of your data, what should it have to prove first?',
    'I can change a password. How exactly do I change my birthday? That’s where these conversations lose me. Before a company asks how it can keep every little detail about me safe, I’ve got a cheaper question. Why do you need to hang on to it in the first place?'
  ],
  creators:[
    'The tool got faster. The argument about who gets paid is taking forever.',
    'If you could put one rule in a deal between artists and AI companies, what would it be?',
    'I’m happy to use a machine to make something. I’m also happy to tell you which parts I made and which parts the machine helped with. Here’s where it gets interesting. Would I be that comfortable explaining the deal to the person whose work helped train it? That’s the conversation I want.'
  ],
  work:[
    'Every time somebody promises to save me an hour, I get nervous about what they’re going to put in that hour.',
    'If a tool saves your team Friday afternoon, who should get Friday afternoon?',
    'Say a piece of software gets my eight hours of work done in six. Beautiful. Now I’ve got two hours. If the reward is two more hours of work, I didn’t get a productivity tool. My boss did. I’d love to see that little detail make it onto the pricing page.'
  ],
  hardware:[
    'I miss the days when buying a thing was the last step in buying the thing.',
    'What feature would you refuse to pay a monthly fee for?',
    'Here’s my test for a smart gadget. I unplug the router. What did I just buy? If the answer is a very attractive paperweight, we may have gotten a little carried away with the word smart. Give me one good, ugly button that still works when the company changes its mind.'
  ],
  platforms:[
    'I’d like to meet the version of me my recommendation feed thinks I am.',
    'What’s the one control over your feed you’d actually use every day?',
    'You watch one guy restore a rusty wrench at two in the morning and suddenly the internet’s got you opening a machine shop. I’d love a button that says, “I was curious once.” Imagine how much space that would free up for things we actually went looking for.'
  ],
  policy:[
    'I want a live demo of the rule. Give it the same stress test we give the software.',
    'Who should be able to challenge a bad decision, and how fast should they get an answer?',
    'Before we call any tech rule a success, I’d like to watch an ordinary person try to use it. No lawyer standing by. No special phone number. Just a laptop and a lunch break. If you can’t get an answer before the sandwich is gone, I’ve got some notes.'
  ],
  AI:[
    'A demo is a first date. I want to see how this thing behaves when we’re both tired on a Tuesday.',
    'What job would you hand to an AI today, and what would you still double-check?',
    'I like AI. I’m also the guy who wants to see the blooper reel. Show me the five minutes before the perfect demo, when somebody’s whispering, “Why’s it doing that?” That’s the part that tells me whether I want to put this thing to work or just appreciate it from a safe distance.'
  ],
  Technology:[
    'My favorite new feature is still the one that lets me turn the other new features off.',
    'What would convince you to switch from the setup you already have?',
    'I’ve got a complicated scoring system for technology. Did it make my day easier? That’s it. That’s the system. If I need three accounts, a tutorial and a weekend on a support forum to save four minutes, congratulations. You’ve invented a hobby.'
  ],
  Politics:[
    'I’d love to see campaign promises come with a little progress bar.',
    'What would you measure six months from now to decide whether this actually worked?',
    'I want one button on every political speech. “Remind me in six months.” Play the original clip, pull up the numbers, and let’s see how it went. Same button for everybody. And yes, you can put one on this show. I can already see how that might come back to bite me.'
  ],
  Headlines:[
    'The first headline gets all the attention. I’m usually more interested in the correction.',
    'If you had the people involved on this mic, what would you ask them?',
    'I’m going to try something radical. I’m leaving a little room to be wrong. My first reaction gets about thirty seconds. Then I want the detail that might change it. If you’ve found that detail, you’re exactly who I want on the line.'
  ],
  World:[
    'I’d like to hear this story told by somebody who actually lives there.',
    'What detail do you think gets lost when we look at this from here?',
    'There’s a big difference between looking at a place on a map and having to get your kids to school there tomorrow morning. That’s the interview I’d like to hear. What changed when you got up today? What are the rest of us missing?'
  ],
  Culture:[
    'Is this a cultural moment, or did five apps just show us the same clip?',
    'What would you still be talking about if the view counts disappeared?',
    'I’d love to spend a week with every like counter turned off. Let me decide whether I laughed before I find out how many other people did. I’m a little worried about what I’d discover about my taste. I’m curious enough to try it anyway.'
  ],
  Discovery:[
    'I’m always curious about the part of an experiment that surprised the people running it.',
    'If you got the team on the phone, what’s the first thing you’d ask?',
    'You know what I like about a good experiment? You can spend years being absolutely sure of something, and then one little measurement gets a vote. I’d love to see that happen a little more often outside the lab. Starting right here behind this microphone.'
  ]
};
function angleFor(s){
  const title=s.title, text=title+' '+s.summary;
  if(/\b(?:kill(?:s|ed|ing)?|dead|death[s]?|died|murder|rape|abuse|assault|suicide|victims?|shooting|violence|fatal|slur|racis[mt]|massacre|war|bombing|airstrike|missile|terrorism|tragedy|child safety|trauma|abduction|injured|genocide|famine|military attack)\b/i.test(text))return 'serious';
  if(!['AI','Technology','Politics'].includes(s.topic))return s.topic;
  if(/\b(?:regulat\w*|antitrust|legislation|lawmakers?|bill)\b/i.test(title)&&/\b(?:AI|tech|apps?|social media|internet|data|platforms?)\b/i.test(text))return 'policy';
  if(s.topic==='Politics')return 'Politics';
  if(/\b(?:apologi[sz]\w*|apology|backlash)\b/i.test(title))return 'apology';
  if(/\b(?:privacy|cyber\w*|hack\w*|data breach|ransomware|passwords?|surveillance|leak\w*|personal data)\b/i.test(title))return 'security';
  if(/\b(?:copyright|artists?|musicians?|songwriters?|royalties|licensing|creators?)\b/i.test(title))return 'creators';
  if(/\b(?:workplace|productivity|workers?|jobs?|automation|workforce)\b/i.test(title))return 'work';
  if(/\b(?:gadgets?|smart home|smart device|subscription|smartwatch|smart TV|smart speaker)\b/i.test(title))return 'hardware';
  if(/\b(?:reddit|tiktok|youtube|feeds?|social media|recommender|instagram|memes?|facebook)\b/i.test(title))return 'platforms';
  return s.topic;
}
function commentary(s){
  const angle=angleFor(s);
  const [hot,question,take]=angles[angle];
  return {hot,question,take,angle};
}
module.exports={commentary,angleFor};

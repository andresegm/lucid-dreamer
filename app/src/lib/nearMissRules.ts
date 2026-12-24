/**
 * What counts as a moment you could have noticed, as keyword rules in English and Spanish.
 * Sentences are tested with accents removed and straight apostrophes, so patterns are written without accents
 * ("sueno", "vole"). The first rule that matches a sentence names it, so order is strongest first.
 */
export type NearMissKind =
  | 'questioned' | 'false-awakening' | 'gone' | 'changed' | 'impossible' | 'body' | 'broken'
  | 'creature' | 'animal' | 'place' | 'scene' | 'odd' | 'danger' | 'fiction' | 'wondered'

export interface NearMissRule {
  kind: NearMissKind
  pattern: RegExp
  /** An ordinary reading of the same words; the rule is passed over when this matches too. */
  unless?: RegExp
}

/** `once`: a dream full of zombies is one chance to notice, not one per sentence. */
export const KINDS: Record<NearMissKind, { label: string; weight: number; once?: true }> = {
  questioned: { label: 'You nearly caught it', weight: 9 },
  'false-awakening': { label: 'False awakening', weight: 8 },
  gone: { label: 'Someone who has died', weight: 7 },
  changed: { label: 'Something changed form', weight: 6 },
  impossible: { label: 'Something impossible', weight: 6 },
  body: { label: 'A body that wasn’t right', weight: 5 },
  broken: { label: 'Something didn’t work', weight: 5 },
  creature: { label: 'A creature', weight: 4, once: true },
  animal: { label: 'An animal out of place', weight: 4, once: true },
  place: { label: 'Out of place or time', weight: 4 },
  scene: { label: 'The scene jumped', weight: 3 },
  odd: { label: 'Something odd', weight: 3 },
  danger: { label: 'Danger', weight: 1, once: true },
  fiction: { label: 'Like a game or a film', weight: 1, once: true },
  wondered: { label: 'You wondered', weight: 1, once: true },
}

const WATCHING = /\b(?:movies?|films?|shows?|series|episodes?|tv|documentar\w+|watch(?:ed|ing)?|costumes?|halloween|dressed (?:up )?as|pelicula|serie|disfra\w+)\b/i

export const RULES: NearMissRule[] = [
  {
    kind: 'questioned',
    pattern: /\b(?:(?:this|it|that)(?:'s| is| was| must be| might be| could be| had to be) (?:just |only |all )?a dream(?! (?:journal|diary|sign))|(?:this|it|that|everything) (?:feels|felt|seems|seemed) like a dream|am i dreaming|was i dreaming|i'?m dreaming|(?:realized|realised|thought|knew|wondered|felt|if|whether) (?:that |if |like )?i (?:was|am|might be|must be) dreaming|thought (?:it|this|that) (?:was|had) (?:all |just )*(?:been )?(?:all |just )*a dream|was (?:all )?(?:that|this|it) (?:all )?(?:just )?a dream|is this (?:a dream|real)|(?:wasn'?t|was not|isn'?t|can'?t be|couldn'?t be) real|reality checks?|pinched (?:myself|my)|looked at my hands|counted my fingers|era un sueno|estaba sonando|estoy sonando|esto no es real|no era real)\b/i,
  },
  {
    kind: 'false-awakening',
    pattern: /\b(?:false (?:awakenings?|wak(?:e|en)ings?)|i w(?:o|a)ke up,? (?:and|in|but|to)|woke up (?:again|in my (?:bed|room))|thought (?:that )?i (?:had |was )?(?:actually |really |finally )?(?:awake|awakened|woken|woke)|falso despertar|me desperte (?:y|en|pero))\b/i,
    // Waking for real, noted at the end of an entry
    unless: /\b(?:wrote|write|writing|journal|irl|real life|waking life|sweating|back to sleep|alarm|to the bathroom|escrib\w+|vida real)\b/i,
  },
  // The dream journaler's shorthand for a false awakening, in capitals only
  { kind: 'false-awakening', pattern: /\b(?:had|have|an?|the|in) FAs?\b/ },
  {
    kind: 'gone',
    pattern: /\b(?:who (?:had |has )?(?:died|passed away)|deceased|(?:is|was) (?:supposed to be|already) dead|(?:knew|remembered|realized|realised) (?:that )?(?:he|she|they) (?:is|was|were|had) (?:dead|died|passed away)|alive again|(?:came|come|back) (?:back )?(?:to life|from the dead)|(?:my|our) (?:late|dead) (?:grand\w+|mother|father|mom|mum|dad|parents?|brother|sister|uncle|aunt|friend|husband|wife|dog|cat)|(?:grand\w+|mother|father|mom|mum|dad|parents?|brother|sister|uncle|aunt|husband|wife) (?:\w+ ){0,3}(?:alive|(?:had|has|have) (?:died|passed away))|(?:abuel[oa]s?|papa|mama|padre|madre|ti[oa]|herman[oa]) (?:\w+ ){0,3}(?:viv[oa]s?|muert[oa]s?|fallecid[oa]s?|que murio)|difunt[oa]s?|que (?:ya )?(?:murio|fallecio))\b/i,
  },
  {
    kind: 'changed',
    pattern: /\b(?:turned into|transform(?:ed|ing)? into|transformed|changed into|morphed|shape-?shift\w*|shift(?:ed|ing)? into|mutat(?:ed|ing)|(?:became|become) an? (?:\w+ )?(?:man|woman|girl|boy|kid|child|baby|dog|cat|bird|parrot|wolf|lion|snake|fish|monster|zombie|vampire)|took (?:[\w']+ ){1,2}form|(?:was|were|is)(?:n't| not) an? \w+ any ?more|se (?:convirtio|convertia|convirtieron|transformo|volvio) en|convertid[oa]s? en)\b/i,
    unless: /\b(?:turned into (?:the|a|an|my|our) (?:\w+ )?(?:street|road|lane|alley|driveway|parking|lot)|changed into (?:\w+ ){0,3}(?:clothes|pajamas|pyjamas|shorts|suit|swimsuit|dress|shoes|uniform))\b/i,
  },
  {
    kind: 'impossible',
    pattern: /\b(?:impossible(?! to\b)|imposible(?! (?:de )?\w+[aei]r\b)|breath\w* under ?water|levitat\w+|(?:walk|walked|pass|passed|went|go|ran|run|reach|reached|phased?) (?:right |straight )?through (?:a |the )?(?:walls?|doors?)|teleport\w*|invisible|invincible|portals?|hover(?:s|ed|ing)?|magic(?:al)?|wands?|potions?|(?:a|the|cast\w*) spells?|parallel universe|(?:another|alternate|other) dimension|time travel\w*|(?:back in|travel+ed (?:back )?(?:in|to)) time|travel+ed (?:back )?to the (?:past|future)|was in the future|super ?powers?|(?:opened|closed|closing|moved|moving|turned|started) (?:\w+ )?(?:by itself|on (?:its|their) own)|reconstruct\w* itself|(?:disappeared|vanished)|atravese (?:la|una) (?:pared|puerta)|teletransport\w*|flotando|invisibles?|magia|desaparecio|respirar? (?:bajo|debajo del) (?:el )?agua)\b/i,
  },
  {
    kind: 'impossible',
    pattern: /\b(?:float(?:ing|ed))\b/i,
    unless: /\b(?:water|boat|ship|yach?t|yatch|sea|ocean|pool|river|lake|raft|dock|log|life ?(?:jacket|vest)|swim\w*)\b/i,
  },
  {
    kind: 'impossible',
    pattern: /\b(?:fly|flying|flew|volando|vol(?:e|aba|abamos|ar))\b/i,
    unless: /\b(?:planes?|airplanes?|airports?|airlines?|flights?|pilots?|helicopters?|tickets?|avion(?:es)?|aeropuerto|vuelo|flying (?:from|debris|glass|bullets)|time (?:flew|flies)|(?:an?|the|fruit) fly|(?:flew|fly) (?:in|back|home) (?:from|for))\b/i,
  },
  {
    kind: 'body',
    pattern: /\b(?:(?:teeth|tooth) (?:\w+ ){0,3}(?:fall\w*|fell|loose|crumbl\w*|br[eo]ak\w*|broke\w*|came out|overlap\w*|missing)|(?:lost|losing) (?:a|my) (?:tooth|teeth)|(?:skin|hair) (?:\w+ ){0,5}(?:fall\w*|fell|fallen|shed\w*|melt\w*|missing|pink|purple|green|blue)|(?:see|saw) my (?:own )?(?:organs|bones|heart|muscles|ligaments|insides)|(?:extra|six|seven|too many|missing) fingers?|extremely tall|(?:\d+|seven|eight|nine|ten) (?:feet|foot|ft|meters|metres) tall|no (?:face|eyes|mouth|skin)|(?:i )?(?:couldn'?t|could not|can'?t) (?:move|scream|speak|talk|run|open my (?:eyes|mouth))|(?:legs|body|arms) (?:\w+ ){0,3}(?:heavy|wouldn'?t move|didn'?t work)|dientes? (?:\w+ ){0,3}(?:ca\w+|floj\w+|rot\w+)|(?:caian?|cayeron|cayo) (?:los |un |mis )?dientes?|no (?:podia|pude) (?:moverme|correr|gritar|hablar))\b/i,
  },
  {
    kind: 'broken',
    pattern: /\b(?:(?:lights?|switch(?:es)?|phone|clock|watch|doors?|guns?|shotgun|weapons?|brakes?|car|keys?|elevator|buttons?|computer|flashlight) (?:\w+ ){0,5}(?:did nothing|didn'?t (?:work|turn on|turn off|do anything|respond|start|dial)|wouldn'?t (?:work|turn on|turn off|start|stop|open|close|lock|dial|fire)|stopped working|(?:wasn'?t|weren'?t|not) working)|(?:hard time|trouble|problems?) (?:\w+ ){0,3}(?:switch(?:es)?|lights?|dialing|brakes?)|(?:couldn'?t|could not|can'?t|unable to|not able to) (?:\w+ )?(?:read|dial|find (?:my|the|our) (?:\w+ )?(?:car|phone|way|room|class\w*|keys?|exit)|turn (?:on|off)|tell (?:the |what )?time)|(?:letters?|words?|numbers?|text) (?:\w+ ){0,2}(?:changed|changing|moved|moving)|thought it said|(?:car|phone|bike|wallet|keys|bag) (?:\w+ ){0,6}(?:was|were|had) (?:gone|missing)|(?:luz|luces|interruptor|telefono|reloj|puerta|carro|coche) (?:\w+ ){0,3}no (?:funcion\w+|prend\w+|encend\w+|servia|abria)|no (?:podia|pude) (?:leer|marcar|prender|encender))\b/i,
  },
  {
    kind: 'creature',
    pattern: /\b(?:zombies?|vampires?|werewol(?:f|ves?)|aliens?|monsters?|demons?|demogorgon|cyborgs?|robots?|ghosts?|dragons?(?! ball)|witch(?:es)?|goblins?|giants?|mermaids?|dinosaurs?|muggles|death eaters?|zombis?|vampiros?|hombres? lobo|extraterrestres?|monstruos?|demonios?|fantasmas?|brujas?|dragones|dinosaurios?)\b/i,
    unless: WATCHING,
  },
  {
    kind: 'animal',
    pattern: /\b(?:sharks?|crocodiles?|alligators?|snakes?|anacondas?|pumas?|cheetahs?|leopards?|panthers?|gorillas?|elephants?|giraffes?|octopus|jelly ?fish(?:es)?|lions?|tigers?|wolves|(?:a|the|black|brown|grizzly|polar) (?:bear|wolf)|bears|(?:killer )?whales?|sea lions?|dolphins?|slugs?|(?:giant|huge|enormous) (?:\w+ )?(?:spiders?|bugs?|insects?|birds?|fish|rats?|cats?|dogs?|frogs?)|(?:dog|cat|shark|bird|horse|fish|animal)s? (?:talked|spoke|yelled|said|told)|tiburon(?:es)?|serpientes?|culebras?|cocodrilos?|leones|tigres?|osos?|lobos|ballenas?|delfin(?:es)?)\b/i,
    unless: /\b(?:zoo|aquarium|museum|safari|toys?|stuffed|photos?|pictures?|zoologico|acuario|movies?|films?|tv|documentar\w+)\b/i,
  },
  {
    kind: 'place',
    pattern: /\b(?:(?:bigger|smaller|taller|larger|longer|shorter|darker|wider|higher) than (?:usual|normal|in real life|it (?:really |actually )?(?:is|was|should))|(?:looked|looks|was|were) (?:a |so |very |much |really |completely |totally |kinda |kind of |sort of |little |bit |way )*different(?! (?:people|kinds?|types?|colou?rs?|sizes?|ages?))|(?:not|nothing) like (?:it is |they are )?in real life|(?:doesn'?t|does not|don'?t|didn'?t) (?:actually |really )?(?:exist|live there|live here)|extra (?:rooms?|floors?|doors?|hallways?)|secret (?:room|passage|tunnel|door)s?|(?:is|was|were|'s) supposed to be (?:in|at|winter|summer|night|day)|my old (?:\w+ )?(?:school|house|home|apartment|job|classroom|bedroom|room|neighbou?rhood)|childhood (?:home|house|bedroom)|i was (?:a )?(?:kid|child|teenager|little|young|younger) again|looked (?:so |much |a lot |really |very )?younger|(?:mom|mum|dad|mother|father|parents|grand\w+) looked (?:so |really |very )?young|(?:mi|la) (?:viej[oa]|antigu[oa]) (?:casa|escuela|colegio)|mi (?:escuela|colegio|casa) (?:viej[oa]|antigu[oa])|era diferente|mas grande de lo normal)\b/i,
    unless: /\b(?:movies?|films?|ending|episodes?|photos?|pictures?|pelicula|fotos?)\b/i,
  },
  {
    kind: 'scene',
    pattern: /\b(?:(?:dream|scene)s? (?:scene )?(?:then )?(?:skip(?:s|ped)?|shift(?:s|ed)?|change[sd]|jump(?:s|ed)|switch(?:es|ed))|scene (?:shift|change|skip)|f(?:ou|i)nd (?:myself|ourselves) (?:in|at|on|back|inside|outside|surrounded|standing)|next thing i kn[eo]w|fast[- ]forward|(?:suddenly|all of a? ?sudden),? (?:i|we) (?:was|were|am|are|'m)|(?:i'm|i am|i was|we were|we are) suddenly (?:in|at|on|inside|back)|now (?:i'm|i am|i was|we were|we are) (?:in|at|on|inside|back)|(?:de repente|de pronto),? (?:estaba|estabamos|estoy)|(?:el sueno|la escena) cambi\w+|apareci en)\b/i,
    unless: /\bright now\b/i,
  },
  {
    kind: 'odd',
    pattern: /\b(?:weird(?:ly)?|strange(?:ly)?|odd(?:ly)?|bizarre|surreal|wtf|(?:did(?:n'?t| not)|does(?:n'?t| not)|made|makes) (?:\w+ )?(?:no |any |much )?sense|for (?:some|whatever) reason|out of nowhere|out of place|(?:wasn'?t|was not) supposed to|somehow|rar[oa]s?|extran[oa]s?|no ten(?:ia|ian) sentido|por algun(?:a razon| motivo)|sin razon)\b/i,
    unless: /\b(?:(?:would|will) be (?:weird|strange|odd)|(?:made|makes) (?:perfect |total |more )?sense|(?:te|la|lo|los|las|me) extran[oa]s?)\b/i,
  },
  {
    kind: 'danger',
    pattern: /\b(?:chas(?:ed|ing) (?:me|us|after (?:me|us))|(?:was|were|being|got) (?:being )?(?:chased|attacked|stabbed|shot|tied up)|(?:attack|shoot|shot|kill|hurt)(?:ed|ing)? (?:at )?(?:me|us)\b|tsunami|apocalypse|earthquake|lava|explosions?|exploded|assassins?|killer(?! whale)|hurricanes?|tornado(?:es)?|end of the world|bombs?|(?:me|nos) (?:perseguian?|atacaron|atacaban?|querian? matar)|persiguiendo(?:me|nos)|terremoto|explosion|fin del mundo)\b/i,
    unless: WATCHING,
  },
  {
    kind: 'fiction',
    pattern: /\b(?:(?:like|in) (?:in )?(?:a|some (?:kind|sort) of) (?:\w+ )?(?:game|movie|film)|counter[- ]?strike|cs (?:map|1\.6)|gta|zelda|minecraft|pokemon|runescape|mario kart|zombie mod|harry potter|hogwarts|voldemort|star wars|batman|superman|spider-?man|avengers|superhero(?:es)?|game of thrones|third person|spawned|(?:como|en) un (?:video ?juego|juego|pelicula))\b/i,
    unless: /\b(?:watch(?:ed|ing)?|theat(?:er|re)|cinema|cine)\b/i,
  },
  {
    kind: 'wondered',
    pattern: /\b(?:i wondered (?:why|how|where|whether i|if i)|app?arently|surprisingly|i rationali[sz]ed|i was (?:so |really |very |a little |a bit )?(?:confused|shocked|astonished|surprised|amazed)|me pregunte|aparentemente|al parecer|me sorprendi)\b/i,
  },
]

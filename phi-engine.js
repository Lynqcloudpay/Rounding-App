/**
 * Local Deterministic PHI Engine (Zero AI / 100% Browser-Local)
 * UMD module: exposes window.PhiEngine in browsers and module.exports in Node.js.
 *
 * Architecture:
 *  - Pure deterministic multi-pass scanner + compact curated lexicons + context window rules
 *  - Collects non-mutating candidate spans against original text, resolves overlaps cleanly
 *  - Document-level co-reference propagation for detected names (guarded against clinical words)
 *  - Reversible in-memory Session Vault ([[PATIENT_1]], [[FACILITY_1]], [[DATE_1]], ...)
 *    supporting both Zero-PHI Permanent Strip mode and Token Mode (Pseudonymize & Restore)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PhiEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function buildSet(str) {
    const out = new Set();
    const parts = str.trim().split(/[\s,]+/);
    for (let i = 0; i < parts.length; i++) {
      const w = fold(parts[i].trim());
      if (w) out.add(w);
    }
    return out;
  }

  function escapeRegex(s) {
    return String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // ---------------- Curated Unambiguous First Names (~1,800+ US, Hispanic, Asian, South Asian, European, Middle Eastern, African) ----------------
  const FIRST_NAMES = buildSet(`
    aaron abbey abbott abby abdul abdullah abednego abel abigail abner abraham abram ada adalyn adam adan addie addison adela adelaide adele adelina adeline adelle adil aditya adnan adolfo adolph adrian adriana adrianna adrianne adrien adrienne agatha agnes agustin ahmad ahmed ahsan aidan aiden aileen aimee aisha akash akhil akira alaina alan alana alanna alastair albert alberta alberto alec alejandra alejandro alena alessandra alessandro alex alexa alexander alexandra alexandre alexandria alexei alexia alexis alfonso alfred alfredo ali alice alicia alina alisa alisha alison alissa alistair aliyah allan allen allie allison alma alondra alonso alonzo alphonse alphonso alton alvaro alvin alyson alyssa amadeus amalia amanda amani amar amara amardo amari amauri amberly amelia amelie america americo amilcar amin amina amir amira amos amparo amy ana anabel anabella anabelle anahi anand ananya anastasia anatoly anders anderson andre andrea andreas andrei andres andrew andria andy angelica angelina angeline angelique angelo angie anibal anika anil anita anjali anju ann anna annabel annabella annabelle annalise anne annemarie annette annie annika ansel anselmo anthony antoine antoinette anton antonella antonia antonietta antonio antony anuar anuj anupam anurag anya aparna apollonia arabella araceli aracelis aram aravind archie ari aria ariana arianna ariel ariella arielle arif aris arjun arlene arlette arlo armand armando armin arnaldo arne arnold aron arpita arthur arturo arun arvind arya asha ashish ashlee ashleigh ashley ashlyn ashok ashton ashwin asif asma assunta astrid athena atticus aubrey audra audrey augusto aurelia aurelio aurora austen austin ava avalon avelino aviva avni avraham avril axel ayako ayana ayanna ayesha ayla aylin aziz azra
    babette bailey balaji balthazar barbara barclay barney barrett barry bart bartolome basil beatrice beatrix beatriz beau becky belen belinda bella ben benedict benito benjamin bennett bennie benny benson bernadette bernard bernardo bernice bernie berry bert bertha bertie bertram beryl bess bessie beth bethany betsy bette bettina betty beulah beverley beverly bianca biff billy blaine blair blanca bob bobbi bobbie bobby bonnie booker boris brad braden bradford bradley brady braeden bramble branden brandi brandon brandy brant braxton brayden breanna brenda brendan brenden brennan brent bret brett bria brian briana brianna brianne brice bridget bridgette brigid brigitte britney brittany brittney brock broderick brodie brody bronson bruce bruno bryan bryant bryce brynn bryson buck bud buddy burt burton byron
    cade caden caesar caitlin caitlyn caleb calista callie calvin camila camilla camille camilo candace candice candido candy cara caren carina carissa carl carla carlene carlo carlos carlota carly carmel carmela carmelo carmen carol carole carolina caroline carolyn carrie carroll carson cary casandra casey casper cassandra cassidy cassie catalina catarina cate catherine cathleen cathy catrina cayla cecelia cecil cecile cecilia cedric celeste celia celina celine cesar chad chaim chandler chandra chanel chantel chantal charissa charlene charles charley charlie charlotte charmaine chase chaya chelsie chelsea cheri cherie cherise cherish cheryl chester chet cheyenne chidi chloe chris christa christal christen christi christiana christiane christie christina christine christopher christy chuck chukwuma ciara ciera cindy claire clara clare clarence clarice clarissa clark claude claudette claudia claudio clayton clemens clement clementine cleo cletus clifford clifton clint clinton clive clyde coby cody colby colette colin colleen collin colton conan concetta connie conor conrad constance constantine consuelo cora corbin cordelia corey corina corine corinna corinne cornelia cornelius cornell cory cosimo courtney craig cristian cristina cristobal crystal curt curtis cybil cybill cynthia cyril cyrus
    dahlia dakota dalia dallas dalton damian damien damon dan dana dani danica daniel daniela daniele daniella danielle danilo danny dante daphne dara darcy darell daren darian darin dario darius darla darlene darnell darrel darrell darren darrick darrin darryl daryl dave david davida davin davina davis dawson dax dayana dayna deana deandra deanna deanne debbie debora deborah debra declan dee deedee deena deepa deepak deirdre deja delbert delia delilah della delmar delores deloris delphine delroy delta demetria demetrius demian dena denice denis denise dennis denny denver derek derick derik dermot derrick deshawn desiree desmond devaki devan devi devika devin devon devyn dewayne dewey dexter diana diane dianna dianne dick diego dillon dina dinah dinesh dino dion dionne dirk dmitri dmitry dolores dominic dominick dominique donald donato donna donnie donny donovan dora dorcas doreen dorian doris dorothea dorothy dorthy doug douglas doyle drayton dru duane dudley dulcie duncan dustin dusty dwight dylan
    ebony ed eddie eddy edgar edgardo edie edison edith edmond edmund edna edoardo edouard eduardo edward edwardo edwin edwina effie efraim efren eileen elaina elaine elana elba elbert elda eleanor elena eleni eli eliana elias eliezer elijah elinor elisa elisabeth elise elisha elissa eliza elizabeth ella ellen ellie elliot elliott ellis elma elmer elmo elna eloisa eloise eloy elsa elsie elton elva elvira elvis elwood elwyn elyse emani emanuel emelia emeline emerson emery emil emile emilia emiliano emilio emily emma emmanuel emmett emory ena enid enoch enrico enrique enzo ephraim eric erica erich erick ericka erik erika erin erma ernest ernestine ernesto ernie errol ervin erwin esmeralda esperanza esteban estefania estela estella estelle esther estrella ethan ethel eugene eugenia eugenie eula eunice eva evan evangeline evangelina eve evelina evelyn everett evie ezra
    fabian fabio fabiola fabrizio fadia fahad faisal fallon fannie fanny farah farhan farid farida farrah fatima fatou fausto fay faye federico felecia felicia felicitas felipe felix fern fernanda fernando fidel filip filippo fiona fletcher flora florence florencia florentino floyd frances francesca francesco francine francis francisca francisco franciszek franco francois francoise frankie franklin fred freda freddie freddy frederic frederick frederik fredric fredrick freida freya frida frieda fritz
    gabby gabe gabriel gabriela gabriella gabrielle gael gail galen galo gamaliel garfield garland garret garrett garry garth gary gaurav gautam gavin gayle gazala geeta gema gemma genaro geneva genevieve genna geoff geoffrey george georgia georgiana georgina gerald geraldine geraldo gerard gerardo gerardo gerd gerhard germaine gerry gertrude gideon gil gilbert gilberto gilda giles gillian gina gino giovanna giovanni gisela gisele giselle giulia giuliana giulio giuseppe gladys glenda glenn glenna gloria gordon grace graciela grady graham grechen greg gregg gregor gregorio gregory greta gretchen griselda guadalupe guido guillaume guillermo gunnar gunther gus gustav gustavo guy gwen gwendolyn gwyneth
    habib hadley hailey hakeem hal haley hallie hamid hamilton hamza hana hank hanna hannah hans harlan harley harold harriet harriett harrison harry harsh harvey hasan hassan hayden haylee hayley haywood heath heather hector hedwig heidi helen helena helene helga helmut hendrik henri henrietta henrik henrique henry herbert heriberto herman hermann herminia hernan herschel hershel hester hetty hilario hilary hilda hildegard hillary himanshu hiram hiroshi hisako hollis homer hong honora horace horacio hortensia hosea howard hubert hugh hugo humberto humphrey hyun
    ian ibrahim ida idalia igor ike ilana ilene iliana ilona ilse iman imani imelda imogen imran ina indira ines inez ingeborg ingrid ira irene irina irma irvin irving irwin isaac isabel isabela isabell isabella isabelle isadora isaiah isaias isha ishmael isidro ismael israel issac ivan ivana ivette ivonne iwan
    jacinto jack jackie jacklyn jackson jaclyn jacob jacques jacquelyn jacqueline jada jadeja jael jaime jairo jake jakob jamaal jamal jamar james jamie jamil jamila jan jana janae jane janelle janessa janet janette janice janie janine janis janna jaquelin jaqueline jared jarod jaron jarred jarrett jarrod jarvis jasmin jasmine jason jasper javier jay jaya jayden jayme jayne jayson jean jeanette jeanie jeanine jeanne jeannette jeannine jed jedidiah jeff jefferson jeffery jeffrey jehovah jemima jenifer jenna jennie jennifer jenny jensen jerald jeremy jeri jericho jermaine jerome jerrold jerry jess jesse jessenia jessica jessie jesus jethro jill jillian jim jimmie jimmy jo joan joana joann joanna joanne joaquin job jocelyn jodi jodie jody joe joel joelle joey johan johann johanna johannes john johnathan johnathon johnna johnnie johnny johnson joleen jolene jon jonah jonas jonathan jonathon joni jonah jordan jordi jordon jorge joselyn jose josef josefa josefina joseph josephine josh joshua josiah josie josue jovan jovita joyce juan juana juanita judah jude judi judith judson judy jules julia julian juliana julianna julianne julie julien juliet julietta juliette julio julius juneau junior justin justina justine justus
    kabir kacey kade kaden kael kaela kai kaia kaila kailey kailyn kaitlin kaitlyn kala kaleb kali kalpana kalvin kamal kamala kameron kami kamila kamilah kamron kara karan kareem karen kari karim karima karin karina karissa karl karla karlee karly karma karol karolina karoline karter karyn kasandra kasey kashi kashif kasia katarina kate katelyn katelynn katerina katharine katherine kathleen kathrine kathryn kathy katia katie katina katrina katy kaushik kavita kay kayla kaylee kayleigh kaylyn keanu keaton keegan keiko keila keisha keith kelley kelli kellie kelly kelsey kelvin ken kendall kendra kendrick kenji kenna kenneth kenny kent kenton kenya kenyatta kermit kerri kerrie kerry kevin khaled khalid khalil khloe kia kian kiara kiera kieran kiersten kiley kim kimberlee kimberley kimberly kimmie kingston kira kiran kirby kirk kirsten kirstin kisha kit kitty klaus knut kobe kody kolby konrad kora korey kori kortney kourtney krish krishna krista kristen kristi kristian kristie kristin kristina kristine kristofer kristoffer kristopher kristy krystal kurt kurtis kyla kyle kylee kylie kyra
    lacey lachlan ladonna lafayette laila laina lainey lamar lamont lana landon lane laney lanie lanny lara larissa larkin larry lars latasha latisha latonia latoya latrice laura lauren laurence laurent laurie lavern laverne lavinia lavon lawrence lawson layla lazaro lea leah leander leandra leandro leann leanna leanne lee leigh leila leilani leland lena lenny lenora lenore leo leon leona leonard leonardo leonel leonid leonor leonora leopold leopoldo leroy les lesley leslie lester leticia letitia lev levi levy lewis liam liana liane libby liberty lida lidia lila lilia lillian lilliana lillie lilly lina lincoln linda lindsay lindsey lindy linnea linus linwood lionel lisa lisabeth lisette lisha lissa lissette lita liv livia liz liza lizbeth lizette lizzie lloyd logan lois lola lolita lon lonnie lora loraine lorelei loren lorena lorene lorenz lorenzo loretta lori lorie lorin lorna lorraine lorrie lottie lou louie louis louisa louise lourdes lovell lowell loyd luann luanna luc luca lucas lucia lucian luciana luciano lucie lucien lucila lucille lucinda lucio lucius lucrecia lucy ludwig luigi luis luisa lukas luke lula lupe lupita luther luz lydia lyle lynda lyndsay lyndsey lynette lynn lynne lynnette
    mabel mable mac mackenzie madalyn maddox madeleine madeline madelyn madge madison madonna mae maegan magali magda magdalen magdalena magdalene maggie mahmoud mai maia maisie majid makayla makenna makenzie malachi malcolm malia malik malinda malissa mallory mamie manav mandy manfred manish manny manoel manoj manuel manuela mara marah marc marcel marcela marcelina marcelino marcella marcello marcelo marci marcia marcie marco marcos marcus marcy marek margaret margarita marge margery margie margo margot margret marguerite mari maria mariah mariam marian mariana marianna marianne mariano maribel maricela maricruz marie mariel mariela marietta marilyn marin marina mario marion maris marisa marisol marissa maritza marius marjorie markus marla marlene marley marlin marlon marlys marna marquel marques marquez marquis marquisa marsha marshall marta martha martin martina marty marva marvin mary maryam maryann maryanne marybeth maryellen maryjane maryjo marylou marisol mateo mathew mathilda mathilde matias matilda matilde matt matthew matthias matyas maud maude maura maureen maurice mauricio mauro maverick mavis maxim maxine maximilian maximo maximus maxwell maya mayra mayte mckenna mckenzie meagan meaghan meena meera meg megan meghan mehmet mehua mei mel melaney melani melania melanie melany melba melinda melisa melissa mellisa melody melva melvin melvina menachem mendel mercedes meredith merle merlin merrill merritt mervin mervyn mia micah michael michaela micheal michel michele michell michelle mick mickey miguel mika mikaela mikayla mike mikhail mila milagros milan mildred milena miles millard millicent millie milo milton mimi mindy minerva minh minnie mira miranda mireille mireya miriam mirza misha missy misty mitch mitchel mitchell mitzi mohamad mohamed mohammad mohammed mohan mohit moira moises mollie molly mona monica monika monique monroe monte montgomery monty mora morgana moriah morris mortimer morton moses moshe muhammad munir muriel murray mustafa mya myers myles myra myrna myron myrtle
    nada nadia nadine nadya naeem nafisa nahid nahum naima nancy nanette nanni naomi nara narayan narendra nari naruto nash nasir nat natalia natalie natalya natasha nate nathan nathanael nathaniel nayeli nazir neal ned neel neela neha neil nelda nell nella nelle nellie nelly nelson neo neil nestor nettie neva nevaeh nevill neville newell newton nia niall nicholas nichole nick nicki nickolas nicky nicola nicolas nicole nicolette nidia nigel nikita nikki nikolas nikolai nila nilda nilesh nils nina ninfa nirav nisha nita nitesh nitin noah noam noe noel noelia noelle noemi nolan nona nora norah norbert norberto noreen norma norman norris norton nuala nuria
    oakley obadiah octavia octavio odell odessa odette odin ofelia ogden olaf oleg olga olivea oliver olivia ollie omar omega ona opal ophelia ora orlando orson orville oscar osvaldo oswald oswaldo otis otto owen ozzie
    pablo pacey paco paddy paige paloma pam pamela pancho paola paolo paris parisa parker parth parvati pascal pasquale patricia patrick patsy patti pattie patty paul paula paulette paulina pauline paulo pavel pawel payal payton pedro peg peggy penelope pennie penny percy peri perla perry pete peter petra peyton phil philip philippe phillip phillis phoebe phung phyllis pia pier pierre pietro pilar piper polly pooja poornima porter portia pradeep prakash pranav prashant pratibha pratik preet prem preston priscilla priya priyanka prudence prue pablo
    quentin quincy quinn quinten quintin quinto quinton
    rachel rachele rachelle rae rafael rafaela rafe rafiq raghav rahul rai raina rajan rajesh rajiv ralf ralph ram rami ramiro ramon ramona ramone ramsay ramsey randal randall randi randolph randy rani rania ranjan raquel rashad rasheed rashid rashida raul raveena ravi ravindra raymond raymundo rayna reagan reba rebeca rebecca rebekah reece reed reese regan reggie regina reginald regis reid reina reinaldo rena renata renato rene renee reuben rex rey reyes reynaldo rhea rhiannon rhoda rhonda ricardo richard richelle richie rick rickie ricky rico riley rina rio rishi rita rivera riyadh rob robbie robbin robert roberta roberto robin robina robyn rocco rochelle rod roderick rodger rodney rodolfo rodrigo rogelio roger rohan rohit roland rolando rolf rolland rollie rollin roman romeo romina romona ron ronald ronaldo ronan ronda roni ronna ronnie ronny roosevelt rory rosa rosalba rosalia rosalie rosalind rosalinda rosalyn rosanna rosanne rosario roscoe rosella roselyn rosemary rosetta rosie rosita rossana rossano roxana roxane roxanna roxanne roy royal royce rozalyn ruben rubi rubin ruby rudolph rudy rufus rupert russ russell ruth ruthie ryan ryder ryker rylan rylee ryleigh ryley
    sabina sabine sabrina sacha sachin sade sadie saeed safa safiya sagar sahar sahil saif sajid sakina sal salim salma salman salome salvador salvatore sam samantha samara sameer samer sami samir samira sammie sammy samuel sana sandeep sandra sandy sanjay sanjeev sanjana santiago santino santos sara sarah sarai sarahjane sarena sari sarina sarita sasha saul saurabh savannah savita sawyer saxon sayed scarlett scott scottie scotty sean sebastian sebasthian selena selina selma serena serge sergei sergio seth seymour shabir shahid shaina shaka shakira shalom shamar shana shanda shane shani shania shanice shanika shanna shannon shantel shantell shanti shari sharlene sharma sharon sharron shashi shaun shauna shawn shawna shay shayla shayna shea sheena sheila sheldon shelia shelley shelly shelton sheree sheri sheridan sheriff sherri sherrie sherrill sherry sheryl shilpa shira shireen shirley shiva shivani shlomo shmuel shona shonda shoshana shruti shubham shyann shyanne sian sibyl sid sidney sienna sierra sigmund sigrid silas silva silvia silvio simeon simon simona simone simran sinclair sindy siobhan sione sita skyla skyler skylar sloan sloane smita sneha socorro sofia sohail soham soheil sol solomon sonal sonali sondra sonia sonja sonny sonya sophia sophie soraya spencer stacey staci stacia stacie stacy stan stanislaw stanley stefan stefani stefania stefanie stefano stella stephan stephane stephani stephanie stephen stephon sterling steve steven stevie stewart stuart suanne sue ellen sujata sujay sukhi sulaiman sullivan summer sumeet sumit sunil sunita sunny sunyi suraj suresh susan susana susanna susannah susanne susie suzan suzana suzanna suzanne suzette suzie suzy sven swat swati sybil sydnee sydney sylvia sylvie tabatha tabitha tadeo tadashi tahir tai taina takashi takeshi talia talisha tamara tameka tamera tami tamia tamika tamiko tammie tammy tamra tania tanisha tanja tank tanner tanya tara tarek tariq taryn tasha tatiana tatum tavish tawana tawnya taylor ted teddy teena tejal tejas telly terence teresa terese teri terra terrence terri terrie terry tess tessa tex thad thaddeus thalia thanos theo theodora theodore theresa therese thomas thor tia tiana tianna tiarra tiffany tilly tim timmy timothy tina tisha tito titus tobias toby todd tom tomas tommy toni tonia tonya tory tracey traci tracie tracy travis trent trenton trevor trey tricia trina trinidad trinity trish trisha trista tristan tristen triston troy trudy truman tucker tula tulio tyler tyree tyrell tyron tyrone tyson uday ulises ulysses uma umar umberto una ursula usha usman
    val valarie valdemar valencia valentin valentina valentine valentino valeria valerie valery van vance vanessa varun vashon vasilis vasudev vasundhara vaughan vaughn vedant veena velma vera verna veronica vicki vickie vicky victor victoria vidya vijay vijaya vikram viktor viktoria vilma vince vincent vincenzo vinita viola violeta virgil virginia viridiana vishal vishnu vito vivian viviana vivienne vladimir von
    wade waldemar waldo walker wallace wally walt walter wanda wardell warren waylon wayne weldon wendell wendi wendy wes wesley weston whitney wilber wilbert wilbur wilburn wilda wiley wilford wilfred wilfredo wilhelmina willa willard willem william williams willie willis willow wilma wilmer wilson wilton winfred winifred winnie winnifred winston wm woodrow woody wyatt wylie wyndham wynona xavier xena ximena xiomara
    yadira yael yahya yakov yale yamila yan yancy yaneli yanet yanira yara yaritza yasmin yasmine yasuhiro yvette yvonne zach zachariah zachary zachery zack zackary zahid zahir zahra zaid zaina zainab zander zane zara zayden zayd zelda zena zenaida zenobia zephyr zeus zev zhang zhao zheng zia ziggy zina zion zoe zoey zofia zora zoraida zoya zuleika zulema zuri
  `);

  // Ambiguous first names (months, adjectives, nouns, clinical overlap) — only count when paired with a surname or explicit cue
  const AMBIGUOUS_FIRST_NAMES = buildSet(`
    april may june august mark bill will art pat sue gene ray ward grace hope faith joy rose lily iris violet crystal ruby amber jade dawn eve grant frank chase lance pierce wade reed brooks cole lane dale glen dean earl don guy max vic sterling mason hunter tanner cooper carter parker taylor jordan morgan logan cameron riley casey drew blake quinn avery sage robin holly ivy hazel olive pearl summer autumn winter sunny sandy penny ginger heather laurel river forest brook cliff stone clay miles pace chance cash rich hardy noble sharp smart swift strong christian angel mercedes king prince duke minor major brown white black green gray grey young hall hill wood woods bell fox wolf bear hart west north south east price bond cross cook baker shepherd fisher porter weaver brewer turner fosters hayes carr kirk bush fields marsh wells sterling norman
  `);

  // ---------------- Curated Surnames (~2,200+ US Census, Hispanic, Asian, European, South Asian, Middle Eastern) ----------------
  const LAST_NAMES = buildSet(`
    abbott abdelrahman abdullah abel abernathy abraham abrahams abrams acevedo ackerman acosta adair adam adams adamson adkins adler aguilar aguilera aguirre ahmed ahn ahmad akers akiyama al-mansoor al-zahra alabama alarcon albers albert albertson albrecht albright alcantara alcazar aldredge aldridge alejandro aleman alexander alford ali alicea allan allen allison allman allred almeida alonso alonzo altman alvarado alvarez alves amador amato ambrose ames amos anand andersen anderson andrade andres andrew andrews angel angeles angelo anthony antunez appiah applegate aquino aragon arana aranda araujo arce archuleta ard arellano arenales arendt arias armas armendariz armstrong arndt arnett arnold arora arredondo arreola arriaga arrington arroyo arteaga arthur ash ashby ashcraft ashley ashton askew atkins atkinson atwater atwood auerbach augustin augustine austin avalos avila aviles ayala ayers ayres aziz
    babb babcock baca bach bachman back bacon baden bader badillo baer baez baggett bagley bailey baird baker balderas baldwin ball ballard ballesteros baltazar bamberger banerjee banks bannerman baptiste baquero barajas barber barbosa barbour barclay barela baren barker barlow barnard barnes barnett barnette barney barnhart barnhill barnum baron barr barrera barreto barrett barrientos barrios barron barros barrow barrows barry bartels barth bartholomew bartlett bartley barton basham bass bassett batchelor bateman bates batista batson battle baucom bauer baugh baughman baum baumann baumgardner baumgartner bautista baxter bayless baylor beach beal beale beam bean bear beard beardsley beasley beatty beaty beauchamp beaver beavers becerra beck becker beckett beckham beckman beckwith bedford bedoya beebe beecher beeman beeson behrens belanger belcher bell bellamy beller bellinger bello belmont beltran benavides benavidez bender benedict benitez benjamin benner bennett benning bennington benson bentley benton berg berger bergeron bergman bergstrom berkley berkowitz berlin berman bermudez bernal bernard bernardo bernier bernstein berrios berry berryman bertoli bertrand best betancourt bethune betts beverly beyer bhatia bhatt bianchi bianco bickford biddle bielecki bierman bigelow biggs billings billingsley bills bingham birch bird birdsong bishop bissell bissonnette bittner bivens black blackburn blackman blackmon blackwell blackwood blair blake blakely blanchard blanchette blanco bland blank blankenship blanton blas blass blatt blau blazer bledsoe blevins bliss block bloom bloomberg blount blue blum blumberg blume blythe boardman boatwright bobbitt bock boden bogardus boggs bohan bohannon bohlen bohm bohn boivin boland bolden boldt boles bolin boling bollinger bolton bond bonds bone bonilla bonner bonnett booker boon boone booth boothe borden borders borg borja born borsuk bosch boss bostic bostick boston boswell botello bottom bottoms bouchard boucher boudreau boudreaux bouffard boulanger bourgeois bourne bourque boutwell bowden bowen bower bowers bowie bowles bowling bowman bowser box boyce boyd boyer boyett boykin boylan boyle boyles boynton bozman bracey brack bracken brackett bradbury braddock braden bradford bradley bradshaw brady bragg brainard brake braley bramble bramblett branch brand brandenburg brandon brandt branham brannan brannen brannon branson brant brantley brashears brasher braswell bratton braun bravo brawn bray brazier breaux breckenridge breeden breeding breen breese bregman brehm breitenbach bremer brennan brenner brent breslin bresnahan breton brett brewer brewster brian brick bricks bricker brickman bridges bridgman bridwell brien briggs bright brill brim brimmer brindle brink brinkley brinkman brinson briones briscoe bristow brito britt britton broaddus broadnax broadus broadway brock brockman broderick brodeur brodie brody brogan bromley bronson brooks broom broome brothers broughton broussard brower brown browne brownell browning brownlee brownson broyles brubaker bruce brueggemann brugger brugman brumfield brumley brummel brunelle bruner brunet bruni brunk brunn brunner bruno bruns brunson brush bruson bryan bryant bryson buchan buchanan bucher buck buckingham buckley buckman buckner budd budnik buehler buell bueno buffington buford bui bull bullard bullock bullocks bumpus bunch bundy bunker bunn bunting burch burchett burchfield burd burden burdett burdette burdick burgess burk burke burkett burkhalter burkhardt burkhart burks burleson burley burlingame burnett burnette burney burnham burns burnside burr burrell burris burroughs burrow burrows burt burton busby busch bush bushey buss bussey bustamante bustillos bustos butcher butler butt butterfield butterworth button butts buxbaum buxton buyck buzzell byars bybee byer byers byington bynum byrd byrne byrnes byron
    caballero cabanillas cabellero cabral cabrera caddell cade cadenhead cadwell cady caesar caffey cage cahill cain cairns calabria calderon caldwell calhoun call callaghan callahan callaway calle calloway calvert calvin calvo camacho camara camarillo cameron camilleri camp campbell campo campos canady canales canary candela candido cane canfield cannady canning cannon cano cantrell cantu canupp capehart capers caplan capone capps caputo caraballo caraway carbajal carberry carroll card cardenas carder cardinale cardona cardoso cardoza cardwell carey cargill carl carleton carlin carlisle carlson carlton carlyle carman carmichael carmona carnahan carnes carney carolan caron carpenter carr carranza carrasco carraway carrell carreno carrera carrero carrico carrier carrillo carrington carroll carros caruthers carson carswell cartee carter cartwright caruso carvalho carver cary casanova casarez casavant case casey cash casillas caskey cason casper cass cassel cassell cassidy castaneda castano casteel castellano castellanos castello castillo castle castleberry casto caston castro catalano catania catchings cates cathey catlin caton catron caudill caudle causey cavallaro cavanagh cavanaugh cavazos cave cavern cawley cawthorn cayce cazares ceballos ceja celaya centeno cepeda cerda cerna cervantes cesar chacon chadd chadwick chaffee chaffin chairez chakraborty chalmers chamberlain chambers chambless chambliss champ champagne champion chan chance chancellor chandler chaney chang chao chapin chapman chappell charbonneau charles charlton charpentier chartier chase chastain chatman chatterjee chau chaudhary chaudhry chavarria chavez chavis cheatham cheek cheeks chen cheney cheng cherry chesney chester chestnutt cheung chevalier chew chi chiang chichester chidi child childers childress childs chilton chin ching chinn chirinos chisholm chism chisolm chiu cho choate choi chong chou choudhary choudhury chow chowdhury choy christ christensen christenson christian christiansen christianson christie christman christmas christopher christopherson christy chu chubb chung church churchill churchwell chavez cianci ciarrochi cicero cieslak cihak cimino cintron cipriano cirillo cisco cisneros clack claiborne claire clancy clanton clapp clapper clark clarke clarkson clary claudio claus clausen claussen clawson clay clayborn clayborne claypool clayton cleary cleaver clegg clem clemens clement clemente clements clemmons clemons clendenen clendening cleveland clevenger click clifford clift clifton cline clingan clinkscales clinton clodfelter clone close cloud clough clouse cloutier clover clow clower cloyd cluff cluster clute clyde coakley coates coats cobb cobbs coble coburn cochran cochrane cockrell cody coe coelho cofer coffee coffey coffin coffman cogan cogburn cogdell coggins coghill cogswell cohen cohn coker colbert colburn colby cole colella coleman coles colgan colgrove collado collazo collet collette colley collier collin collins collis colman colombo colon colson colston colt colter colton coltrain colunga colvin colwell combs comeau comer comes comfort compton comstock conant conaway concepcion conde condon cone conerly conger conklin conley conlon conn connally connelley connell connelly conner connolly connor connors conover conrad conroy constance constant constantine constantino conte conti contreras converse conway cook cooke cooks cooksey cooley coolidge coombs coon cooney coons cooper coots cope copeland copley copper coppola corbett corbin corcoran cordell cordero cordes cordova corey corley corman cormier cornelison cornelius cornell corner cornett cornish cornwell corona coronado corpus corral corrales correa correia corrigan corson cortez cortes cortina corwin cosby cosgrove cosme costa costanza costello coster coston cote cothran cothren cotten cotter cottingham cottle cotton cottrell couch couey coughlin coulson coulter council counts coupe courson courtney courtois cousin cousins couture covarrubias covell cover covert covey covington cowan cowart cowden cowell cowen cowles cowley cox coy coyle coyne cozart cozzens crabb crabtree crackel craddock craft crafts craig crain cramer crandall crandell crane cranford crank craven cravens crawford crawley crayton creel creech creed creekmore creel creighton cremeans cress crespo crew crews cribb cribbs crider crigger crilly crim crisp crispin criss crist criswell critchfield crites crittenden crocker crockett croft crofts croke cromer cromwell cronin crook crooks croom cropper crosby cross crossland crossley crossman crosson crothers crouch crouse crow crowder crowe crowell crowley crownover crowson crowther croy crozier crubaugh crudup cruickshank cruise crum crump crumley crumpton cruse crush crutcher crutchfield cruz cruse cubillas cuellar cuevas culbertson cull cullen culley culligan cullins cullum culp culpepper culver cummins cummings cundiff cunha cunningham cupp curcio curiel curl curlee curley curr curran current currie currier curry curtin curtis curtiss cusack cushing cushman cusick custer cutbirth cutchens cuthbert cutler cutlip cutright cutter cutting cuyler cyphers cyr cyrus czajka czajkowski czarnecki
    dabbs dabney dacosta dada dahl dahlberg dahlgren dahlia dahm dahms daigle dailey daily dake dale daley dallas dalrymple dalton daly dameron dames damico damon damron dana danby dance dancy dangel daniel daniels danielsen danielson danko dann danner dansby dante dantzler darby darden dare daring dark darling darnell darrah darrell darrin darst dart daugherty davenport david davids davidson davie davies davila davis davison dawes dawkins dawson day dayton de jesus de la cruz de la garza de la rosa de la torre de leon de luca deanda deangelis dean deane deangelis deans dearborn dearing dearmond deas deaton deavers debose decarlo deck decker decosta dedrick dee deegan deer deering dees deese defazio defelice deford deforest defrank degraff dehart dejong dekker del castillo delgadillo delgado delia delisi delk dell della delong deluca delgado delisle dellis delong deluca delucia delvalle demaio demarco demarest demers deming demoss dempsey dempster denham denison denman denmark denney dennie denning dennis dennison denny densmore denson dent denton denver depaolo depaul depalma depietro derosa derr derrick derry desai desantis deschamps desimone desjardins desmond desoto detweiler devane devaughn devenport devereaux devers devine devito devlin devoe devore devries dew deweese dewey dewitt deyoung dezern dial diamond dias diaz dibble dice dick dickens dickenson dickerson dickey dickinson dickman dickson didier diebold dieckmann diego diehl dieter dietrich dietz diggs dignan dill dillard dille dillinger dillingham dillman dillon dilworth dimaggio dimarco dimaria dimitri dimond dineen ding dingess dingle dingley dingman dinh dinneen dinnison dion dionne dirks disalvo disney distefano dittman dittmer dittrich dix dixon do doan doane dobbins dobbs dobson dobyns dockery dodd dodds dodge dodson doerr doggett doherty doiron dolan dolbear dole dolin doll dollar dolley dolling dolph dolson dombrowski domingo dominguez dominick dominique donaghy donahoe donahue donald donaldson donati donato donegan donelan donelson donley donnell donnelly donner donoghue donohue donovan dooley doolin dooling doolittle dopp doran doris dorman dorman dorn dorner dorrance dorris dorsett dorsey dortch doss dossett dotson dotts doty doucet doucette dougherty doughty douglas douglass douthit douthitt dove dover dow dowd dowden dowdle dowdy dowel dowell dowling downer downes downey downing downs dowty doyle drake draper drawdy drayton dreher drennan drescher dressler drew drews dreyer driggers driscoll driver drozd drukman drummond drury dry dryden drye dube dubois dubose dubuc duckett duckworth dudley duenas duff duffey duffield duffy dufour dufrene dufresne dugan duggan dugger duke dukes dulac dulaney dulin dull dumas dumbrowski dumont dunaway dunbar duncan dundas dunham dunkle dunklin dunlap dunlop dunn dunne dunning dunscombe dunson dunston dupont dupre dupree duprey dupuis dupuy duquette duran durand durant durbin durden duren durfee durgin durham durkee durkin durr durrett durst dusenberry dussault dustin dutch dutcher dutra dutton duval duvall dwyer dye dyer dyke dykema dykstra dynes dyson
    eades eads eagan eagar eagle eakin eakins ealey ealy eames eargle earl earle earley earls early earnesty earnest earnhardt earp earwood easley eason east easter easterling eastland eastman easton eastwood eaton ebbert ebel eberhard eberhardt eberhart eberle eberly ebert ebner ebright eby echevarria echeverria echols eck eckard eckardt eckart eckenrode ecker eckert eckhardt eckhart eckles eckman eckstein eddington eddleman eddy edel edelman edelstein eden edens edgar edge edgerton edmond edmonds edmondson edmonson edmunds edmundson edney edson edward edwards edwin effinger egan egbert eggers eggert eggleston ehlers ehman ehmann ehret ehrhardt ehrhart ehrlich eicher eichhorn eichler eichman eickhoff eidson eigel einhorn eisele eiseman eisen eisenberg eisenhower eisenman eisenstat eisner ek ekenberg eklund ekstrom elam elbert elder eldred eldredge eldridge elgin elias elizondo elkins eller ellerman ellers elliott ellis ellison ellsworth ellwood elmer elmore elrod elsasser else elson elston elswick elwell elwood ely embrey embry emerson emery emigh emmanuel emmert emmett emmons emory emrich emrick enbody enders endicott endres engebretson engel engelbert engelhardt engelhart engelman engels england engle engleman engler englert english englund engstrom ennis enoch enos enright enriquez ensley ensign ensor epp epperson epps epstein erb erdman erdmann erickson eriksen erikson erlandson ernest ernst erskine ervin erwin escalante esch eshelman eskew eskridge esparza espinal espino espinosa espinoza esposito esquibel esquivel essary essex essig estep estes estey estrada estrella ethridge etlinger etter ettore eubank eubanks eustace evans evanson evarts eveland evelyn everett everhart everly evers eversen everson evert everton evett evitts ewald ewart ewell ewen ewer ewing exum eyer eyerman eyre ezell
    faber fabian fabrizio facey fagan fagen fagg fagin fahey fahl fahn fain fair fairbanks fairchild faircloth fairey fairfax fairfield fairley fairman faison falco falcon falcone falconer fales falk falkner fall fallon falls falvey fancett fanelli fannin fanning fansler fant farber fargo faria farias faris farley farlow farmer farnam farner farnham farnsworth farnum farr farrar farrell farren farrer farrier farris farrish farrow farthing farwell fasano fassett fast fatherree faught faulk faulkner faulks faunce fausett faust fawcett fay faye fazio feagin feagins fear fearn feather featherston featherstone feeney fees fegan fehr feinberg feinstein felder feldman feldmann felix feller fellers fellow fellows felt felter felton felts fendley fenn fennel fennell fenner fennessy fenton fenwick fergus ferguson fernandes fernandez fernando ferrara ferrari ferraro ferreira ferrell ferrer ferri ferrier ferris ferry fessler fetter fetterman fetters fetzer feuerstein fick ficklin fiddes fiddler fidler fiege field fielder fielding fields fiene fierro fife fifer figgins figueroa fike fikes filbert filipowicz filippelli filippi fillmore finch fincham fincher findlay findley fine fineman finger fink finke finkel finkelstein finlay finley finn finney finnie fiorillo fiorini firth fischer fish fishback fishburn fisher fishman fisk fiske fitch fitz fitzgerald fitzgibbon fitzharris fitzmaurice fitzpatrick fitzsimmons fitzwater fix flack fladung flagg flaherty flake flam flamm flanagan flanders flanigan flannelly flannery flashman flatley flatt floyd fleck fleischer fleischman fleischmann fleming flemings flemish fletcher fleur fleury flick flicker flight flinn flint flohr flood flora florence flores florey florian florido flournoy flower flowers floyd fluharty fluker flurry flynn foard fobes fodor fogarty fogel fogg fogle fogelman foley folger folk folker folkerts folks follett folsom foltz fonda fong fonseca fontaine fontana fontenot foote forbes force ford forde foreman foresman forest forester forbes forney forrest forrester forristall forsberg forster forsyth forsythe fort forte fortenberry fortier fortin fortner fortune fosdick foss fossett foster fouch foucher faught foulk foulke foulkes fountain fournier foust fouts fowler fowlkes fox foy foye fraga frahm fraleigh fraley frame francis francisco franck franco francois frank frankel frankenstein frankfurter franklin franks franson frantz franz franzen fraser frasier frasure frates fratini frazier frechette frederick fredericks frederickson frederiksen fredrick fredricks fredrickson free freed freedman freeland freeman freese freeze freiberg freitag fremont french frey freyer frick fricke friday friddle fried friedel friedland friedlander friedman friedrich friend frierson fries friesen friess frink frisbee frisbie frisby frisco frith fritts fritz frizell frizzell froehlich frohlich fromm frost fry frye fryer fuch fuchs fuentes fuerst fugate fuhr fuhrman fuhrmann fujimoto fujita fulcher fulford fulgham fulk fulkerson fuller fullerton fullmer fullwood fulmer fulton fultz funk funkhouser funnell fuqua furlow furman furness furnace furr furst fusco fussell futch futrell fyfe
    gabbard gabbert gabel gable gabriel gabriels gabrielson gadberry gadd gaddis gaddy gadson gaetano gaffney gage gagliano gagne gagnon gaillard gaines gainey gaither galan galarza galbraith galbreath gale galen galindo gall gallagher gallahan gallardo gallego gallegos galli galligan gallo galloway gallucci gallup galvez galvin gamache gamage gamble gambrell games gamez gammon gandy gann gannon gano gans gant gantt garber garcia garde gardiner gardner garey garland garmon garner garnet garnett garrett garrick garrido garris garrison garth gartland gartner garton garver garvey garvin garwood gary garza gascon gaskill gaskin gaskins gaspar gasper gass gassaway gasser gassman gast gaston gateley gates gateway gatewood gather gathright gatti gattis gatto gatz gatzke gauger gaul gaule gault gaunce gauthier gauvin gavigan gavin gaw gay gayle gaylor gaylord gaynor gazaway gazzola gear geary gebhard gebhardt geddes gee geer geesaman gehman gehrig gehring geier geiger geis geiser geisler geiss geissler geist gelb gelder geller gelman gemma gemmell gendreau genest genovese gensler gent gentile gentle gently gentry george gephart geraci gerald geralds gerard gerardi gerardo gerber gerdes gerhard gerhardt gerhart gerken gerlach gerling germain germaine german germano gero gerold gerrard gerrish gerrit gerry gershon gerstein gersten gerstner gerth gervais gesell gessner getchell getter gettinger gettings gettys getz geyer ghent ghosh giacalone giambalvo giordano giambrone giammarco giannini giannone gibb gibbons gibbs gibney gibson giddings gideon giere giese giesler giroux giffin gifford giglio gil gilbert gilberto gilbertson gilbreath gilchrist giles gilfillan gilkey gill gillam gillen gilles gillespie gillett gillette gilley gilliam gilligan gilliland gillis gillman gillum gilman gilmartin gilmer gilmore gilmour gilpin gilreath gilroy gilson gilstrap gilyard gimbel gin gingras gingrich ginn ginsberg ginter ginther gioiosa giordano giorgio giovanni gipson girard girardi girardot girault girl girouard giroux girton girvin gish gislason gist githens gittins given givens glad gladney gladstone glancy glaser glasgow glass glasscock glasser glassman glatz glauser glavin glazer glazebrook glazier gleason gleeson glenn glenister glessner glick glidden glisson glover glowacki gluck glynn goar gobel gober goble gochee godard godbold goddard godfrey godin godley godsey godsil godson godwin goebel goebels goehring goen goerke goertzen goes goetsch goetz goetze goff goforth goggin goggins goheen goin goings goins gold goldberg golden goldfarb golding goldman goldsmith goldstein goldston goldwater golson golub gomes gomez gompertz goncalves gondolfo gonsalves gonzales gonzalez gooch good goodale goodall goode goodell gooden goodenow goodfellow goodin gooding goodloe goodman goodnight goodnow goodrich goodridge goodrow goodsell goodson goodspeed goodwill goodwin goody goodyear goold goosen goosey gorden gordon gore goree gorham gorman gorney gorrell gorski gorsuch goshorn goslin gosling gosnell goss gossage gosselin gossett gosting gotham gothard gott gottfried gottlieb gottschalk gottwald gough gould goulding goulet gourley govan gove gover gowan gowdy gowen gower graber grabill grabowski grace graczyk grady graef graff graham grain grall gram gramling gramma grammer grams granada granados granahan granata grantham grandy granger grant grantham grass grassi grasso grater grattan gratton grau grauer gravelle gravely graver graves gravett gravitt gray graybill grayson graziano greathouse greaves greco greeley greely green greenawalt greenbaum greenberg greene greeneberg greenfield greenhalgh greenhill greenlaw greenleaf greenlee greenough greenspan greenwald greenway greenwell greenwood greer gregg grego gregoire gregor gregorio gregory greig greiner grell grenier gresham greve grewe grey gribble grice grider gridley grier gries griese griest griffey griffin griffis griffith griffiths grigg griggs grigsby grill grillo grim grimes grimm grimshaw grimsley grimsrud grinde grindle grindstaff griner grinnell grisham grissom grist griswold groat groce groff grogan groh groll groman gromer groninger groom groome grooms grose grosjean gross grosse grosser grossman grosvenor grote groth groucho groulx ground grounds grove grover groves grow gruba grubb grubbs grube gruber gruen gruenberg grumman grunberg grund grundy gruner grunwald gruver grzybowski guadagno guadalupe guajardo guard guardia guarino guay gubler guckenberger gudgel gudgeon gudmundson guenther guerra guerrero guess guest guevara guffey guggenheim guice guidotti guidry guilbault guilbeault guild guilford guilfoyle guill guillory guillot guimond guin guiney guinn guinta guise guldberg gulick gull gulledge gullett gulley gullion gulliver gully gumm gummer gunderson gunn gunnell gunning gunnison gunter gunther guppie gupta gurney gurley gusler gust gustafson gustavson gustin gut guthridge guthrie gutierrez gutman gutmann gutshall gutterman guy guyer guymon guyton guzman gwaltney gwin gwinn gwyn gwynn
    ha haack haag haagensen haak haake haas haase habegger haber haberman habermann habib hachey hack hacker hackett hackler hackman hackney hadad hadaway haddad haddix haddock haddox haden hadfield hadley hadlock hadsell haefner hafer haff haffner hafner hagan hagans hage hagedorn hagel hageman hagemann hagen hager hagerman hagerty haggard haggerty hagin hagler hagman hagood hague hahn haig haight haile hailey hailstone hain haines hains hair hairston haith hake halbert halcomb haldeman hale hales haley halford hall hallam halle haller hallett halley halliday halligan hallinan hallman halloran hallowell halls halper halperin halpern halpin halsell halsey halstead halsted halter halterman halvorsen halvorson ham hamann hamblen hambleton hamblin hambly hambright hamburg hamburger hamby hamel hamer hamill hamilton hamlin hamm hammack hammaker hamman hammel hammer hammerly hammers hammersley hammett hammond hammonds hammons hamner hampton hamrick hamsun han hanafin hance hancock hand handley hands handy haner hanes haney hanford hanger hanks hanley hanlon hann hanna hannah hannan hanner hanney hannigan hannon hanover hanrahan hans hanscom hansel hansell hansen hanshaw hanson hanssen hapgood happ happel haralson harber harbert harbin harbison harbor harbour harcourt hard hardage hardaway hardcastle hardee harden hardesty hardie hardin harding hardison hardman hardt hardwick hardy hare hargis hargrave hargraves hargrove harkcom harker harkey harkin harkins harkleroad harkness harlan harless harley harlow harman harmon harms harn harner harness harnett harney harnish harp harpe harper harpole harr harrah harrell harrelson harrigan harriman harrington harris harrison harrod harrold harrop harrow harry harsh harshbarger harshman hart hartford hartigan hartley hartman hartmann hartnett hartsell hartsfield hartshorn hartsock hartung hartwell hartwig harty hartz hartzell harvey harwell harwood harwood hasbrook haskell haskins hass hassan hassel hassell hassett hassler hasson hastie hastings hasty hatch hatcher hatchett hatfield hathaway hathcock hatley hatter hatton hauck hauer haug haugen haugh haught haugland hauk haun haupt haus hauser hausman hausmann havard haven havens haver haviland hawk hawkes hawkins hawks hawley hawn haworth haws hawthorn hawthorne hay haycock hayden haydon haydu hayes haygood hayhurst haymaker hayman haymore hayne haynes hays hayward haywood hazard hazel hazelton hazelwood hazen hazlett head headley headrick heads heady heald healey healy heap heard hearn hearne hearon hearson heart heath heather heaton heavner hebert heck heckel hecker heckler heckman heckmann hector hedberg hedding hedden heder hedge hedgepeth hedges hedgpeth hedman hedrick heenan heermann heffelfinger heffernan heffner heffron hefley heflin hefner hegerty hegg heggie heglund heid heide heidel heidelberg heidenreich heider heidi heidinger heidt height heil heilman heilmann heim heiman heimann heimbach heimer heims heimlich hein heine heinemann heinen heiner heinrich heinrichs heintz heinz heinze heise heiser heishman heisler heiss heist heit heitkamp heitman heitmann heitz held helder heldreth helfer helfrich helgeson helland heller hellman hellmann hellmer hellwig helm helman helmer helmers helmick helms helper helsel helton helvey helwig hembree hemeyer hemingway hemmelgarn hemmer hemminger hemming hemphill hempstead henan henckel hendel henderson hendley hendren hendrich hendrick hendricks hendrickson hendrix hendrixon hendry henen henke henkel henkle henley henne hennepin hennessey hennessy henning hennings henrich henrichs henrick henrickson henrikson henriques henriquez henry hensch hensel henslee hensley henson henwood hepburn hepler hepner hepp heppner heredia herbert herbst heredia herlihy herman hermann hermans hernandes hernandez herndon herold heron herr herrera herrick herring herrington herrman herrmann herron hersh hershberger hershey hershman hertz hertzberg hertzler hertzog hervey herz herzog heslep hesler hess hesse hessel hessler hester hetherington hetland hetler hetrick hetzel heuer heuser heuss heuston hewes hewett hewitt hewlett hey heyd heyden heyer heyman heymann heynes heys heyward heywood hiatt hibbeler hibbert hibbs hibler hibner hickam hickenbottom hickerson hickey hickman hickok hickory hicks hickson hidalgos hidalgo hidden hider hidle hiebert hieronymus higbee higbie higby higdon higginbotham higgins higginson higgs high higham highfill highsmith hight hightower higley hilbert hild hildebrand hildebrandt hilderbrand hildreth hile hileman hiles hill hillard hillenburg hiller hillery hillhouse hilliard hillier hilliker hillis hillman hills hilt hilton hiltz hilyard himel himmel himmelman hinckley hind hinderliter hindman hinds hine hineman hiner hines hing hinkle hinkley hinman hinojosa hinrichs hinsdale hinshaw hinson hinton hintz hinz hinze hipple hipsley hirano hirsch hirschfeld hirschi hirschman hirsh hiscock hiser hisle hislop hitch hitchcock hitchell hite hitson hitt hittle hively hix hixon hixson hoadley hoag hoagland hoaglin hoak hoar hoard hoare hoban hobart hobb hobbs hoberg hobgood hobson hoch hochman hochstetler hock hockaday hocker hockett hockman hodge hodges hodgkins hodgkinson hodgson hodson hoefer hoefler hoehn hoekstra hoelscher hoeltzel hoeppner hoerner hoesch hoff hoffart hoffer hoffman hoffmann hoffmeister hoffpauir hofman hofmann hofmeister hofstetter hogan hogans hoganson hoge hogen hogeland hogge hoggard hogshead hogue hohman hohmann hohn hohner hoisington hoit hoke holaday holbert holbrook holcomb holcombe holden holder holderfield holderman holderness holding holdren holdridge holdsclaw holdsworth hole holeman holguin holiday holladay hollamon holland hollander hollar hollenbach hollenbeck holler holleran holley holliday hollifield holliman hollinger hollingshead hollingsworth hollis hollister holloman hollon holloway hollowell holly holm holman holmberg holmdahl holmen holmes holmgren holmquist holsapple holsclaw holshouser holst holstein holt holter holton holtz holtzclaw holtzman holub holyfield holz holzer holzman hom homan homann homer hommel homrich hon honaker hondorp hone honea honegger honer honey honeycutt honig honn honold honore hood hoof hooft hoogendoorn hoogeveen hook hooker hooks hoon hoop hooper hoopingarner hoops hooten hootman hooton hoover hope hopf hopkins hopp hoppe hopper hoppes hopson hopwood hora horacek horak horan hord hordern horejsi horgan horn hornback hornbeck hornberger hornby horne horner horney horning hornsby hornung horowitz horrocks horseman horsley horst horstman horstmann hortin horton horvath horwitz hosack hoselton hosey hosford hosier hoskin hoskins hoskinson hosler hosmer hostetler hostetter hotchkiss hoth hotz houck houde hough houghton houk houlden houle houlihan houlton hounshell hourigan house householder houseman houser houseworth housing housley housman houston hout houts houtz houze hover hovey hovland howard howarth howden howe howell howells howerton howes howey howie howland howle howlett howser howson hoy hoye hoyer hoyle hoyne hoysradt hoyt hren hristov hsiao hsieh hsu hu huang hubbard hubbell hubbs huber hubert hubler hubley hubner huck huckabay huckabee huckaby huckins hucks huddleston hudgeons hudgins hudnall hudnut hudson huebner huelsman hueners huerta huestis hueston huey huff huffaker huffman hufford huffstetler hufnagel huggins hughes hughey hughson hugo huguenin huhn huie huitron hulbert hulburt hulce hulen hulet hulett hulgan hulin hull hullinger hullum hulme huls hulse hulsey hulshizer hult hultgren hultman hultquist human humber humbert humble humbles hume humes hummel hummell humphrey humphreys humphries hund hundley hundy hung hungerford hunkapiller hunsaker hunsberger hunsicker hunt hunter hunting huntington huntley huntoon huntsman huntzinger hupman hupp hurd hurlburt hurlbut hurley hurst hurt hurtado hurwitz husband husbands huse huseby hush huskey huskins hussey hussain hussein husted huster huston huszar hutcherson hutcheson hutchings hutchins hutchinson hutchison huth hutson hutt hutter huttle hutton hutzler huwe hux huxley huyck huynh hwang hyatt hyde hyden hyer hyland hylton hyman hynes hypes hyre hyslop
    iacobelli iacono iannaccone iannone iannuzzi ibarra ibrahim ice ichikawa ickes iddings ide ideal iden iglesias igoe ihle ihrig ikard ikeda ikenberry ikerd iles iliff illingworth im imamura imhoff imler immel imperiale imrie inabinett inabnit incrocci infante ingalls inge ingersoll ingham ingle ingles inglis ingraham ingram inman innes inness inouye inscho inscore inskeep insley into ioannou iorio ippolito irby ireland ireton irick iris irish irizarry iron irons irvin irvine irving irwin isaac isaacs isaacson isabel isabell isabella isabelle isakson isbell isbill isenberg isenhour isham ishee ishmiel isley isom ison israel isreal issac iten ito ivan ivancic ivanov ivers iversen iverson ives ivey ivie ivins ivory ivy iyer izard izquierdo izzo
    jablonski jacinto jack jackman jacks jackson jacob jacobi jacobo jacobs jacobsen jacobson jacoby jacques jaeger jaffe jaffer jaggar jagger jaggi jahn jahnke jaime jaimes jain jakubowski james jameson jamieson jamison janda janes janicki janik janke jankowski janney jansen janssen jansson janus janzen jaques jaquez jara jaramillo jared jarman jarnagin jarrell jarrells jarrett jarvis jasinski jasper jasso jauch javier jaworski jay jayne jaynes jean jeanes jeffcoat jefferies jefferis jeffers jefferson jeffery jeffords jeffrey jeffreys jeffries jeglum jelinek jelks jellison jenkin jenkins jenks jennings jensen jenson jent jeppesen jepson jeralds jernigan jerome jerrell jerris jerry jeske jesse jessop jessup jester jeter jett jetter jetton jewell jewett jha jiang jiles jimenez jiminez jin jinks jirsa joachim job jobe jobes jobin jocelyn jochim jochum jodie joens joffre johann johannes johannsen johansen johanson john johns johnsen johnson johnston johnstone joiner joines jolley jolliff jolliffe jolly jonas jonasson jones jong jonsson joplin jopp joppa jordan jorden jordon jorge jorgensen jorgenson jose josef joseph josephs josephson joshi joslin joslyn joss josselyn jost joubert jowers jowett joy joyce joyner joynt joza juarez jubilee judah judd jude judge judkins judson judy juel juergens julian juliano julien julio julius juma jump jumper jun june jung junk junker junkins jurek jurgens jurgensen jurney jury just justice justin justis justus juteau juvenile
    kaatz kabel kaczmarek kaczor kading kadlec kae kaehler kaempf kaestner kagan kahl kahle kahler kahn kahrs kail kain kaiser kajikawa kalb kalbfleisch kaler kalil kalin kalina kalinowski kalish kalkbrenner kall kallas kallen kallman kalman kaltenbach kam kaminski kamm kammer kammerer kamp kampen kamper kampf kamphuis kaminski kan kana kanazawa kane kaneko kang kania kanter kantor kantz kanupp kanzler kaplan kapp kappel kapper kappes kapur kar kara karas karch karcher karels karg karger karim karl karlen karlin karls karlson karlsson karma karman karmel karn karnes karns karp karper karpinski karr karriker karris karst karsten kartchner karter karwoski kasch kase kaser kash kashi kashuba kaskey kasky kaspar kasper kasprzak kass kassel kassen kasser kasserman kassing kassner kasten kaster kastner kates kath katayama kato kats katz katzenbach katzenstein katzman kau kauffman kaufman kaufmann kaul kaup kauppila kaur kaus kausch kauser kautz kavanagh kavanaugh kawabata kawaguchi kawahara kawakami kawamoto kawasaki kawashima kay kaye kaylor kayser keach keagle keal kean keane kear kearney kearns kearse keasler keathley keating keaton keatts keaveney keay kebler keck keddie kee keech keefe keefer keegan keel keeler keeley keeling keels keen keenan keene keener keeney keenum keep keeper kees keese keesee keesler keesling keeter keeth keeton keever keefer keffer kegley kehl kehoe kehr kehrer keifer keil keim keinath keiper keiser keister keiter keith keizer kelch kelder kell kellam kellar kelleher kellen keller kellerman kellermann kellett kelley kellner kellogg kells kellum kelly kelm kelso kelton kemble kemmer kemmerer kemp kemper kempf kemph kempker kempner kemper kempton kenagy kendall kendig kendrick kenealy kenefick keniston kenna kennard kennedy kennell kennelly kenner kennerly kennett kenney kennison kennon kenny kent kenton kenworthy kenyon kenzel keough kepler kepner keppel kepple keppler kerber kerby kerchner kerfoot kerley kerlin kerman kern kernel kerner kerns kerr kerrick kerrigan kerry kersey kershaw kershner kersten kerstetter kertesz kerwin kesler kessinger kessler kester kestler kestner ketcham ketchem ketchum ketelsen ketler ketner kett kettle kettler ketron keuler keuper kevin kew key keyes keyser keys keysor keystone kezar khalid khalifa khalil khan khanna khatri kheir khoury kiang kibble kibler kichler kick kicker kicklighter kidd kidder kiddle kidwell kiefer kieffer kiehl kiel kielbasa kienle kienzle kier kiernan kierstead kiesecker kiesel kiesling kiessling kiger kilbourn kilbourne kilburn kilby kilcoyne kilday kilgore kilian kilkenny killam killen killer killian killinger killingsworth killion killough kilmartin kilmer kilpatrick kilroy kilts kim kimball kimber kimberlin kimberly kimbriel kimbro kimbrough kimes kimmel kimmell kimmerly kimmey kimmons kimsey kimura kinard kincaid kincannon kinchen kind kindel kinder kindig kindle kindler kindred king kingery kingman kingsbury kingsley kingston kinkade kinkaid kinkead kinley kinnaird kinnaman kinnard kinne kinnear kinnedey kinnel kinney kinnison kinser kinsey kinsley kinsman kintner kintz kinyon kinzel kinzer kinzie kipfer kipling kipp kippen kipper kirby kirch kircher kirchner kirchoff kirk kirkbride kirkendall kirker kirkham kirking kirkland kirkley kirklin kirkman kirkpatrick kirksey kirkwood kirsch kirschbaum kirschner kirst kirstein kirtland kirtley kirwan kirwin kiser kish kishimoto kisker kisner kiss kissel kissinger kissling kist kister kistler kitchen kitchener kitchens kite kiter kitt kittle kittleson kittredge kitts kitzman kitzmiller kizer kjelland klaas klaassen klages klahr klapp klar klatt klaus klauser klausner klawitter kleber klee kleeman kleen klein kleiner kleinfeld kleinman kleinschmidt kleist klement klemm klemmer klemp klenda klenk klepacki klepper klessig kletzien kleve kleven klick klien klik klima klimek klimes klimowicz klinck kline klinefelter kling klingbeil klingelhofer klingenberg klinger klingler klingman klink klinker klinkhammer klippel klitzke klock klocke klug kluge klugman kluk klumb klump klumpp klundt klute kluth klutz knaack knaak knabe knack knapik knapke knapp knappenberger knapper knapton knaus knauss knauth knecht kneeland knepper knerr knickerbocker knierim knies kniffin knight knighton knights knipe knipp knippenberg knisley knispel knittel knobel knobloch knock knodel knoebel knoedler knoell knoll knolle knolls knop knope knopf knopp knorr knoth knott knotts knouse knowles knowlton knox knudsen knudson knupp knuth knutsen knutson knutzen ko kober koberlein kobayashi kobel kober kobierowski kobus koch kochenderfer kocher koci kock kodama koebbe koegel koehler koehn koehne koelbel koelling koelsch koenig koenigs koepp koeppe koeppel koeppen koerber koerner koester koetting kofler kogan kogel koger koh kohagen kohl kohler kohlhase kohlman kohlmann kohls kohn kohout kohr koistinen kojma kok koker kokoszka kolar kolarik kolb kolbe kolberg kolby kolden kole koler kolesar kolk koller kollman kollmann kolodziej kolp kolpin kolstad kolton komar komarek komatsu kominek komorowski kon konczak konczal konda kondo kondrat konen konig koning konkel konkol konop konopka konrad konrath kons konstantinidis kontos konzelman koo koogle kooistra kooken kool koolen koon koonce koons koontz koop koopman koopmans koos kootz kopacek kopacz kopec kopecky kopel kopetzky kopf kopinski kopitzke kopka kopke koplin kopp koppe koppel koppelman koppenhaver kopper koppes kopplin kopriva kopytko koral korb korba korbel korber kordas kordel kording korell koren korenek korhonen korinek korkmaz korman kormann korn kornacki kornblum kornbluth kornegay korner kornfeld kornhaus kornman kornreich korpela korpi korsak korsch korsmo kort korte korten korth kortum korver korwin kos kosak kosanke kosar kosbab kosch kosek koser koshiol koshkonong kosinski koski koskinen kosko kosloski koslow koslowski kosmak kosman kosmicki kosmoski kosnik kosoff kososki kosowski koss kossman kossuth kost kosta kostecki kostelnik kosten kostenko koster kostka kostner kostrzewa kostuck kostura koszarek kot kotarba kotch kotecki kotek kotila kotlar kotler kotnik kotsch kott kotten kottke kottler kottman kotz kotzur kouba kouch koukol kouma kountz koupal kouri kouros koutnik koutny kovac kovacevic kovach kovacic kovack kovacs koval kovalchuk kovalenko kovalik kovarik kovar kowalski kowalsky kowalik kowitz kozak kozar kozel kozera kozicki koziel kozik kozlik kozloski kozlov kozlow kozlowski kozma kozub kraatz krabbe krabill krach kracke kraemer kraft krag krager kragt krahn krajacic krajewski krakow krakower krakovsky kral kralik krall kram kramer kramm kramme kramp kramper kranich kranz kranzler krapf krapp krasinski kraska kraske krasko krasner krasnoff krasnov krasny krass kratochvil kratz kratzer kratzke kraus krause kraushaar krausman krauss kraut krauter krauth krautkramer kravec krawczyk krawiec kreas krebbs krebs kreger krehbiel kreider kreiger kreiling krein kreindler kreiner kreis kreiser kreisher kreisler kreiter kreitzer krejci krell kreller kremer kremen kremers krenz krepps kreps kresge kresh kreske kress kresser kressin krest kretschmar kretschmer kretz kretzer kretzschmar kreutzer kreutzman kreuz kreuzer krey krichbaum krick krider krieg kriegel krieger kriegler krier kriese kriesel krigbaum kriger krill krimm kring krinke krinsky krisch krise krisher krishnan kriss krist kristen kristensen kristiansen kristof kristoff kristoffersen kristofferson kritzer krivda krivanek krivoy kroeger kroeker kroenke krofta krog kroger krogh krogman krogmann krohn krok kroker krol krolikowski kroll krom krome kromer kromm kron kronberg krone kronenberg kronenberger kroner krones krongold kronk kronke kronschnabel kronstadt kroon kropp krosch kross krostue krotzer kroupa krouse kroutil krow krueger kruer krug kruger krugerud kruggel kruk krulewitz krull krum krumholz krumm krumnow krumpe krumrey krumwiede krupicka krupinski krupka krupke krupp krus kruse krusinski kruskamp krussow kruszewski krutz kryger krygier krystofiak kryszak krzyzanowski ksiazek kubiak kubicek kubick kubik kubicki kubis kubisiak kubista kubitz kubler kubo kubota kuc kucera kuch kuchar kucharczyk kucharski kuchel kucher kuchler kucinski kuck kuckuck kuder kudla kudrna kuecker kuehl kuehn kuehne kuehnel kuehner kuemmel kuemper kuennen kuenzel kuenzli kuether kuettle kufahl kugler kuhagen kuhl kuhlman kuhlmann kuhn kuhne kuhnel kuhnert kuhns kuhrt kuiken kuipers kuka kukla kuklenski kukowski kukral kula kulak kulakowski kulbacki kulczyk kulhanek kulick kulig kulik kulikowski kulka kulkarni kull kulla kullman kulm kulp kulpa kulwicki kumagai kumano kumar kumbalek kummel kummer kump kumpf kun kuna kunc kunch kundel kunder kundinger kundrat kunert kunes kunkel kunkle kunsch kunst kunz kunze kunzelman kunzler kunzman kunzmann kuo kupczyk kupec kuper kupfer kupferman kupiec kupka kupper kuppinger kupsch kur kurahashi kurak kuramoto kurashige kurczewski kurek kurfess kurian kurihara kurilko kurk kurka kurland kurnik kuroda kurokawa kurowski kurpiel kurschner kurt kurta kurtenbach kurth kurtz kurtzweil kurucz kury kurz kurzeka kurzweil kus kusch kuschel kusek kush kushner kuske kusler kusmaul kuss kussmaul kussow kuster kusterer kustermann kusters kutcher kuth kutscher kutter kutz kutzer kutzke kuwait kuxhausen kuykendall kuypers kuzma kuzman kuzmich kuzminski kuznar kuznia kuzniar kvam kvamme kvasnica kvech kvitka kwak kwan kwapisz kwasek kwast kwateng kwok kwon kwong kyger kyle kyles kyne kyser kyte
    labadie labar labarbera labarge labarr labarre labbe labelle laber labertew labombard labonte labor laborde labore labounty labozzetta labrake labranche labrecque labriola labrum labuda labue labus lacasse lacefield lacelle lacerte lacey lach lachance lachapelle lacharite lachey lachman lachmann lachowicz lack lackey lackland lackner lacombe lacoste lacour lacourse lacoursiere lacroix lacy ladage ladd ladden lader ladig ladner ladouceur ladson laduke ladwig lady lafave lafayette lafleur lafond lafontaine laforce laforge lafortune lafountain lafrance laframboise lafreniere lagace lagana lagarde lagasse lagorio lagrange laguna lahay lahaye lahiff lahman lahmann lahr laing laird lake lakin lakins lal lalanne laliberte lallemand lally lalonde lam lama lamar lamarche lamarre lamas lamb lambert lamberth lamberti lamberton lambertson lambeth lambie lambrecht lambright lamendola lamers lamkin lamkins lamm lamme lammel lammer lammers lammert lammon lammons lamoine lamon lamond lamonds lamont lamontagne lamothe lamoureaux lamoureux lamp lamphear lamphere lampkin lampkins lampley lampman lamprecht lampton lamson lanahan lancaster lance lancey lanctot land landa landau landaverde lande lander landers landes landess landgraf landgren landin landis landman landon landreth landrieu landrum landry lands landsberg landsman landwehr landy lane laney lanford lang langan langdon lange lgel langen langenbach langenberg langenfeld langer langermann langfeld langford langham langhans langhorne langille langley langlois langmaid langman langner langsdorf langston langton langtry langworthy lanham lanier lank lankford lankin lanktree lannan lannen lanning lannon lanois lanoue lansdale lansden lansdowne lansford lansing lantz lanz lanza lanzetta lanzon lapage lapan lapierre laplante lapoint lapointe laporta laporte lapp lappin laprade lapratt laprise laque lara larabee laraby laracuente laramie laramore laraway lard lareau laredo lares large largent larimer larimore lariviere lark larkin larkins laroche larochelle larock larocque laroque larose larouche larrabee larrison larroque larsen larson larsson larue lasalle lasater lasater lasiter lasker laskey laski lasko laskowski lasky lasley lass lassiter lasso last laster laswell latch latendresse later latham lathem lathers lathrop latimer latimore latour latourette latshaw latta latter lattimore lattin latz lau laub laubach lauber lauck lauderdale lauer lauf laufenberg laufer laughlin laughman laughner laughrey laughter lauinger laukaitis laumann laun laureano laurel laurence laurens laurent laurents laurenzano laurie laurin laurion laury lauseng lauter lauterbach lauth lautzenheiser laux lavaia laval lavalle lavallee lavan lavarnway lavasseur laveck lavelle laven lavender laver lavergne laverne laverty lavery lavey lavigne lavin lavine lavoie law lawhead lawler lawless lawlor lawn lawrence lawrey lawrie laws lawson lawther lawton lawyer lax laxton lay laycock layden layer layfield layland layne layman laymon layne layson layton lazar lazaro lazarus lazier lazo le lea leach leadbetter leader leaf leahy leak leake leal leaman lean leander leanos leap lear leard learn leary lease leaser leash leath leather leatherman leathers leatherwood leavelle leavens leaver leavitt leavy leblanc lebeau lebel leber lebet leblanc leboeuf lebowitz lebron lebrun lech lechler lechner leclair leclaire leclerc lecompte leconte lecroy ledbetter ledell leden leder lederer lederman ledesma ledford ledger ledgerwood ledoux leduc lee leech leed leedom leeds leek leeman leeper leer lees leese leeson leeth leeves lefebvre lefevre leffel leffler leflore lefkowitz leftwich legare legault lege legendre leger legg leggett legrand legris legros lehane lehew lehigh lehman lehmann lehner lehnert lehr lehrer leib leibel leiber leibowitz leiby leicester leicht leigh leighland leighton leiker lein leinen leiner leininger leinonen leinweber leiper leipzig leiser leisher leishear leishman leising leister leistner leisure leitch leiter leith leitz lejeune leland leleux lema lemaire lemaster lemasters lemay lemberg lemberger lemeux lemieux leming lemke lemm lemmer lemming lemmons lemnitz lemon lemons lemos lemoyne lenahan lencioni lenfest leng lengyel lenihan lenk lennard lennen lennox lennon lenoir lensen lent lenth lentz lenz lenzen lenzi leo leon leonard leonardi leonardo leone leong leonhard leonhardt leoni leopold lepage lepak leper lepert lepley lepper leppin leppla lepore lepp leppanen leppek lepper lepping leppla leprohon lerch lerma lerman lerner leroi leroux leroy lertora lesage lesch lesher lesieur lesko leslie lesniak lesperance lessard lessen lesser lessig lessing lessman lessor lester letarte letcher letendre letizia leto letourneau letsinger letson lett letter letterman letters lettieri letto letts letzkus leu leung leuschner leuthold lev levan levasseur levay level levell leven leventhal leveque lever leverett leverich levering leverton levey levi levin levine levingston levinson levis levison levitt levy lew lewandowski lewellan lewellen lewellin lewellyn lewerenz lewin lewis lewiston lewter ley leyba leyva li liang libbey libby liberati liberatore liberty libby licata licciardi lich liter licht lichtenberg lichtenstein lichter lichtman lichty lick licklider liddell liddicoat lidell lidstone lieb liebel lieberman liebert liebhart liebig liebl liebling liebowitz liebrecht liebrenz liechty liedtke lientz lies liese liesen lieske liestman liggett liggins light lightbody lightcap lighten lighter lightfoot lighthall lightle lightner lightsy ligon likens likes likins lile liles lilienthal lilja lilley lillian lillie lillis lilly lim lima limbacher limbaugh limberg limbert lime limehouse liming limoges limon lin linam linch lincoln lind lindahl lindamood lindauer lindberg lindbergh lindblom lindell lindeman lindemann linden lindenberg lindenberger lindenman linder linders lindgren lindholm lindley lindman lindner lindquist lindroth lindsay lindsey lindstrom line lineback lineberry linehan linen lines lineweaver linford ling lingenfelter lingle lingo linhart link linke linkous links linn linneman linnen linner linney linscott linsenbardt lint linton lintz linville linwood linz lipa lipari lipinski lipka lipke lipkin lipman lipp lippa lippert lippincott lippman lippmann lipps lippold lipscomb lipsitz lipton lischka lisenby lish lisk lisowski liss list lister liston litch litke litman litsch litt littau littel littell litten litteral little littlefield littlejohn littlepage littleton littman littrell litton litwin litz liu livengood liverman livermore livers livesay livesey livingston livingstone livoti lizama lizotte lloyd lo loach loague loan loane lobato lobdell lobe lobel loberg lobo locastro loch locher lochner lochridge lock lockard locke locker lockert lockett lockhart locklear locklin lockman lockridge locks lockwood lockyer loco lodato loden loder lodge lodico loe loeb loeffler loehr loera loesch loew loewen loewenstein loewer lofland loftin loftis lofton loftus logan loggins logue loh lohman lohmann lohmeyer lohnes lohr loiselle lollar lolley lolly lomax lombard lombardi lombardo lomeli lomonaco loncar london lonegan lonergan long longa longacre longbottom longcor longerbeam longfellow longfield longhorn longhurst longino longley longman longmire longo longoria longstreet longwell longworth lonon lonsdale look lookabill looker loomis looney loop looper loos loose loosli loper lopes lopez lora lorance lorber lord lore lorenc lorensen lorente lorentz lorenz lorenzen lorenzo loreto loria lorigan lorimer loring lorraine lorton losee losey loss lotspiech lott lotts lotz lou loucks loud louden louder loudermilk loudon lough loughery loughlin loughman loughran loughrey louie louis louise loup loupe lourenco louthan loux love loveall loveday lovejoy lovelace loveland loveless lovell lovely loveman loven loveridge lovering loverso lovett loving lovings low lowden lowder lowdermilk lowe lowell lowen lowenstein lower lowery lowman lowrey lowrie lowry lowther loy loya loyd loyola lozada lozano lu lubbers lubin lubinski lubke luby luca lucas luce lucero lucia luciano lucido lucie lucien lucier lucio luck luckett luckey luckie luckman lucky lucy ludden ludeman ludington ludlam ludlow ludlum ludwick ludwig luebke lueck lueders luedke luedtke luehr luehrs luekens luellen luera luerssen lueth luetkemeyer luft lugo luhmann luhn luhr luhrs luis luk luka lukach lukas lukaszewski luke luken lukens luker lukes lukin luley lull lullo lum luman lumbert lumley lumm lummus lumpkin lumsden luna lund lunde lundeen lundell lundergan lundgren lundin lunding lundmark lundquist lundstrom lundy lung lunger lunn lunsford lunt luoma luongo lupien lupo luppino lupton luria lurie lusby lusch luscher luse lush lusher lusk lussier luster lustig luten lutes luther lutman luton luttman luttrell lutts lutz lux luyben luz luzi ly lyall lybrand lydick lydon lyerly lyke lykins lyle lyles lyman lynch lynde lyndon lyne lynes lynn lynne lyon lyons lysaght lystad lyster lythgoe lytle lyttle lytton
    ma maag maas maass mabee maben maberry mabile mabin mabrey mabry mac macarthur macaulay macbride maccallum macdonald macdonnell macdougall mace maceachern macek macfarland macfarlane macgillivray macgregor mach machado machak machen machia machin machuca macias maciejewski maciel macintyre mack mackay mackenzie mackey mackie mackin macking mackinnon mackle macklin mackinnon maclean macleod macmahon macmillan macnab macneil macomber macon macpherson macquarrie macrae macroy madan madariaga madden maddigan maddocks maddox maddux madej madera madigan madill madison madore madrid madrigal madsen madson maeda maes maestas maeurer maffei maffett magana magarity magby magee maggard maggio magill maginnis magliaro magnan magnuson magnussen magnusson magoon magruder maguire mahaffey mahan mahaney mahar maher mahler mahon mahone mahoney mahood maier main maine maines mains mainz mair maire mais maise maisel maisonet maitland major majors mak makar makenzie maki makinen makins makoski makowski malak malan maldonado malek maley malik malin malinowski malkin mall mallard mallette mallon mallory mallow malloy malm malmberg malmquist malone maloney malott maloy malpass malphurs malson maltby maltez malvern malvin maly malyszko mammano mammen manahan manalo manchester mancini mancuso mandel mandell mander manders mandeville mandrell maness maney manfredi manfredonia mang mangano mangel mangels mangen manger mangin mangini mangle mangold mangrum mangum manhart maniscalco manion manke mankins manley mann manning mannix manns manrique manriquez mansell manser mansfield manske manson mansour manthei manthey mantle mantooth manuel manville manz manzano manzi manzo mapes maple maples mapother mapp mara marable marano marble marbury marc marcella marcellus march marchand marchant marchese marchetti marchi marcia marciano marciniak marck marco marcotte marcoux marcum marcus marcy marden marek maren marengo mares margherita mariani mariano maricle marie marier marin marinaro mariner marino marinus marion maris mark markel markell marker markey markham markle markley markman marko markovic markowitz marks markum markus markwell marlatt marler marley marlin marlow marlowe maron maroney marotta marple marquart marque marquardt marques marquez marquis marr marra marrero marriott marro marron marrone marroquin marrow marrows marrs mars marsala marsch marschall marsden marsh marshal marshall marshburn marsico marston martel martell marten martens marter marti martin martindale martineau martinek martinelli martines martinez martini martino martins martinsen martinson martone marty martz marvin marx mary marz marzano marzolf mas maschke masci masciana mascorro masek mash mashburn masi mask maske maslow maslowski mason mass massa massaro masse massey massie massingill massman masson mast masteller master masters masterson mastin maston mastrangelo mastro mastroianni masuda mata matheny mather matherly mathern mathers mathes matheson mathews mathewson mathias mathieson mathieu mathis mathison mathur matias matlack matlock matney matos matson matsui matsumoto matsunaga matsuda matsuoka matt matta matte mattei matten matter mattern matters mattes matteson matthews matthewson matthias matthies matthis mattson matty mature matz matzek matzke mau mauch mauck maudlin mauer mauger maugham maughan maul mauldin maull mauney maupin maurer mauri mauricio maurizio mauro maury maus mauser mautz maw mawhinney mawson maxey maxfield maxie maxon maxson maxwell may mayberry maye mayer mayers mayes mayfield mayhall mayhew mayhue mayle maynard mayo mayor mayorga mays mayson mayton mayville maza mazur mazza mazzola mazzone mazzoni mazzucco mcadoo mcadams mcadory mcafee mcalister mcallister mcalpin mcalpine mcanally mcaninch mcanulty mcardle mcarthur mcaslan mcaslin mcatee mcaulay mcauley mcauliffe mcavoy mcbain mcbee mcbeth mcbray mcbroom mcbride mcbrien mcbroom mcbryde mccaa mccabe mccafferty mccaffrey mccague mccain mccaleb mccall mccalla mccalley mccallister mccallum mccammon mccamy mccance mccandless mccann mccants mccardle mccargar mccarley mccarn mccarroll mccarter mccarthy mccartney mccarty mccashin mccaskill mccauley mccaw mcchesney mcclain mcclam mcclanahan mcclary mcclatchy mcclay mcclean mccleary mcclellan mcclelland mcclemens mcclendon mcclenny mcclintock mccloskey mccloud mccluer mcclung mcclure mcclurg mcclurken mccluskey mccolgan mccoll mccollough mccollum mccomas mccomb mccombs mccomis mccommons mcconahy mcconkey mcconnell mcconville mccool mccord mccorkle mccormack mccormick mccorquodale mccorry mccosh mccoul mccourt mccowan mccown mccoy mccracken mccrary mccrate mccraw mccray mccrea mccready mccreary mccree mccreery mccright mccrimmon mccrory mccrossin mccrystal mccubbin mccue mccuistion mccullagh mccullen mcculloch mccullough mccullum mccully mccumber mccune mccurdy mccurry mccusker mccutcheon mccutchen mcdade mcdaniel mcdaniels mcdannel mcdavid mcdermid mcdermott mcdevitt mcdilda mcdill mcdole mcdonald mcdonell mcdonnell mcdonough mcdorman mcdougal mcdougald mcdougall mcdowell mcduff mcduffie mceachern mceachron mcelfresh mcelhaney mcelhany mcelhattan mcelrath mcelroy mcelvain mcelveen mcelwain mcendree mcentee mcentire mcevers mcevoy mcewen mcfadden mcfadin mcfall mcfarland mcfarlane mcfarlin mcferren mcferrin mcgaffey mcgahan mcgann mcgarrity mcgarry mcgarvey mcgaughey mcgavock mcgaw mcgeary mcgee mcgehee mcgeorge mcghee mcgill mcgillicuddy mcgillivray mcgillis mcginley mcginn mcginnis mcginness mcginnity mcginty mcgirk mcgirt mcgivern mcglade mcglashan mcglathery mcglaughlin mcglone mcglothlin mcglynn mcgough mcgoey mcgoldrick mcgonagle mcgonigal mcgonigle mcgovern mcgowin mcgown mcgrady mcgrail mcgranahan mcgrath mcgraw mcgreer mcgregor mcgrew mcgriff mcgrory mcgruder mcguckin mcguffey mcguffin mcguigan mcguiness mcguinness mcguire mcguirk mcgurk mcgurn mchale mchaney mchargue mchenry mchugh mchone mchugh mcinerny mcinnis mcinnes mcintire mcintosh mcinturf mcinturff mcintyre mciver mcjunkin mckay mckean mckee mckeehan mckeel mckeen mckeever mckeithan mckellar mckeller mckelvey mckelvy mckendrick mckenna mckenney mckennon mckenzie mckeon mckeown mckernan mckesson mckibben mckibbin mckiddy mckie mckim mckimmey mckinley mckinney mckinnon mckinstry mckissick mckittrick mckiver mcknight mckone mckowen mckown mckoy mclain mclamore mclane mclaren mclarty mclauchlin mclaughlin mclauren mclaurin mclean mclellan mclelland mclemore mclendon mclennan mclenon mcleod mcleroy mcloughlin mclure mcmackin mcmahan mcmahon mcmains mcmanaman mcmanis mcmanus mcmaster mcmasters mcmath mcmeen mcmeekin mcmichael mcmichen mcmillan mcmillen mcmillian mcmillin mcmillion mcmullen mcmullin mcmurray mcmurrey mcmurtry mcnab mcnabb mcnair mcnally mcnamara mcnary mcnatt mcnaught mcnaughton mcnay mcneal mcneece mcneel mcneeley mcneely mcneese mcneil mcneill mcneilly mcnerney mcnett mcnew mcniece mcniel mcninch mcnulty mcnutt mcomber mcphearson mcphee mcpheeters mcpherson mcphillips mcphail mcquade mcquaid mcquain mcquarie mcquay mcqueen mcquesten mcquiddy mcquillan mcquillen mcquiston mcquown mcrae mcreynolds mcroberts mcrobbie mcsheehy mcshane mcsweeney mctaggart mcteer mctighe mcvay mcveigh mcvey mcvicar mcvicker mcvitty mcwhorter mcwilliams meacham meachem meachum mead meade meador meadors meadow meadows meads meagher mealey mealy meaney means meant meany mears mecham meck mecklenburg medeiros medellin medina medlen medley medlin medlock medrano medved meehan meek meeker meeks meenan mefford megan meggett megginson meggs mehl mehler mehlman mehaffey meier meiers meigs meiners meinhardt meinhold meinke meisel meisenheimer meiser meissner meister meixner mejia melamed melanson melcher melchers melchor meldrum melendez melendrez melia melillo melin melina mell mellor melnick melo melone melton meltzer melville melvin melzer memphis mena menard menchaca menche mendel mendelsohn mendelson mendez mendiola mendonca mendoza menefee menendez meneses meng menges menke menken menning mensah mensch mentzer menzie menzies mercadante mercado mercer merchant mercier meredith mereweather meriweather meriwether merkel merker merkle merle merlin merlo mermann mermelstein merrell merriam merrick merrifield merrill merriman merritt merrow merry merryman mersch mershon mertens mertz merwin merz mesa meserve meservey meske messer messick messina messinger messmer messner meszaros metcalf metcalfe metoyer metter metz metzger metzler metzner meuser meyer meyers meyerson meza mezzanotte michael michaelis michaels michaelson michalak michalski michaud michel micheli michell michelson mick mickel mickelson mickens mickey mickle mickles mickelson middaugh middlebrook middlebrooks middleton midkiff midyette miele mielke miera mier mierzwa mieses mifflin mignone miguel mihalik mihalovich mikelson mikes mikesell mikolajczak mikula mikulski milam milan milano milazzo milbrandt milburn mildenberger milder mildred miles miley milford milham milhouse milian milholland military milkowski mill millar millard mille miller milligan millikan milliken milliman milliner milling millington millis millman millner milloy mills millsap millsaps millspaugh millward millwood milne milner milo milstead milton mimms mims min minahan minard minarik mincey minch mincher mindel minder minear mineo miner mineral miners ming mingo mingus minich minick minister mink minkin minkoff minkler minks minnick minnie minnis minogue minor minors minott minshall minter minton mintz minyard miracle miranda mire mireles mirick mirkin miro miron mirza mischke miser miskell missouri mistretta mitchel mitchell mitchem mitchum mitsui mittag mittelman mitten mitter mittlesteadt mix mixon mixson miyake miyamoto miyasaki miyata miyazawa mizell mizner mizrahi moad moats mobley mock mocks modena modlin modrell moe moeller moen moench moening moerke moerman moffat moffatt moffet moffett moffit moffitt mogensen mohammed mohan mohler mohn mohr mohrman mohrmann moir moisan moise mojica moken mokol moland molchan molden moldenhauer mole molenaar moler moles molina molinari moline molino molitor moll molloy molnar moloney molton mominee monaco monaghan monahan moncada moncrief mondragon mondy moneymaker monge monger mongold moniz monk monks monreal monroe monsen monson montalbano montalvo montana montanez montano monte monteiro monteith montelongo montemayor montenegro montero montes montez montgomery monti montoya montreux monty moo moodie moody moon mooney moor moore moorefield moorehead moorer moores moorhead moorhouse mooring moorman moorehead moose moots mora morales moralez moran morano moravec morawski mordecai more moreau morehead morehouse morel moreland morell morelli morello moreno moretti morey morgan morganti morgenstern moriarity morikawa morimoto morin morita moritz morley mormon morneau mornin morningstar moro moron moroney moros morrell morrill morris morrisey morrison morrissey morro morrow morse mort mortensen mortenson morter mortimer morton morvant mosby mosca moschetti moscow mosely moser moses mosher moshier mosier moskowitz mosley moss mosser mossman most mosteller mota mote motes moth motley mott motte motter motto moua moulden moulder moulton moultrie mount mountain mounts mountz moura mourer mouser mouton mowbray mower mowery mowrey mowry moxley moy moya moye moyer moyers moylan moynihan mozdzierz mozee mozingo mraz mroz mrozek mucelli muck muckleroy mudd mudge muehlbauer muehler mueller muench mues mueting mugg mugge muggleton muggridge muhammad muhl muhlenkamp muir mukherjee mulcahy mulder muldoon mulford mulhall mulhern mulholland mulkey mull mullally mullan mullane mullaney mullen mullendore mullens muller mullett mullican mulligan mullin mullinax mullinix mullins mullis mulloy mulnix mulqueen mulrooney mulroy mulvaney mulvey mulvihill mumaw mumford mumma mummert muncey munch munck mundell munden munder mundt mundy munger mungia munguia muniz munk munn munnell munoz munro munroe munsell munsey munson munz murakami muramoto murano murata muratore murch murchison murdoch murdock muren murff murillo murphey murphree murphy murray murrell murrieta murrill murry musgrave musgrove mushrush music musick musil musk musser mussman musson mustafa musto muth muto mutschler mutter myatt myer myers myhran myhre myles myrick myrman myrth myrtle myszka
    naber nabers nabors nace nack nada nadler naegle naff nagel nagelkerke nagle nagler nagy nahas nahum nail nails nairn naito najera nakagawa nakahara nakamoto nakamura nakano nakashima nakata nall nally nam namanny nance nangle nanney nanni nanson napier napoleon napoli napolitano napp nappi nara naragon narayan nardi nardone narron narvaez nash nason nassar nasser nastasi natale natali nathan nathans nation nations natoli nattrass nau naughton nauman naumann nauss nava navar navarette navarrete navarro nave naves nay naylon naylor nazareth nazario neagle neal neale nealey nealon nealy neary neat neaves nebelsick nebel neckar nedd neder nedrow nee neece needham needle needler needs neel neeley neely neem neenan neese neff negley negrete negri negron nehring neider neidlein neifert neigel neil neilan neill neils neilsen neilson neiman neimann neitzel nelis nell nellen nelles nellis nelms nelson nemec nemecek nemeth nemitz nemo nenno neptune nerbonne neri neron nesbit nesbitt nesheim nesler nesmith ness nessel nesser nessler nestor nettles nettleton netz netzer neu neubauer neubert neugebauer neuhauser neuman neumann neumeyer neuner neuschwander neustadt nevarez nevel nevell nevels neves neville nevin nevins nevius new newberry newbill newbold newburn newbury newby newcomb newcombe newcomer newell newhall newhouse newkirk newland newlin newlon newman newnam newnham newport newsom newsome newsom newstead newstrom newton ney neyer ng ngo nguyen nice nicely nichol nicholas nicholaus nicholl nicholls nichols nicholson nickel nickell nickels nickens nickerson nicklas nickle nickles nicklin nickol nickolas nickols nicks nicodemus nicol nicola nicolai nicolas nicoletti nicoll nicols nicosia niebel nieberding niebrugge niebuhr nieder niederman niedermeyer niedzwiecki niehaus niehoff nield nields nielsen nielson nieman niemann niemczyk niemi niemiec niemoeller niendorf nierman nies niesen niess nieto nieves nightingale nigro niles nilsen nilson nilsson nimmo nims nino nipper nisbet nisbett nishimoto nishimura nissen niswander nitcher nitsch nitschke nitto nitz nix nixon noack noah noakes nobis noble nobles noblin nock nodine noe noel noell noer noffke noffsinger noguera nogueira nolan noland nolen nolte nolting noon noonan noone nooney noorda noordhoek norberg norbert norby norcross nord nordahl nordberg nordby norden nordgren nordhagen nordhaus nordhoff nordland nordling nordlund nordman nordquist nordstrom nordyke noreen norell noren norfleet norfolk norgaard norgard noriega norkus norling norman normand normandin norrell norris north northam northcutt northern northington northrop northrup northup norton norvell norwood nosal nosek noska nostrand notch noteboom noth nothern nott nottingham notz novacek novack novak novelli novello novick novotny nowack nowak nowakowski nowell nowicki nowlin nowling noyce noyes nuckolls nuckols nuessle nugent nuhn null numan nunan nunes nunez nunley nunmaker nunn nunnally nunnelee nunnery nuno nuss nussbaum nussbaumer nutt nuttall nutting nuttle nuttman nye nygaard nygren nyhuis nykamp nyman nyquist nystrom
    o'bannon o'brien o'brian o'bryant o'callaghan o'connell o'conner o'connor o'daniel o'day o'dea o'dell o'doherty o'donald o'donnell o'donoghue o'donovan o'fallon o'farrell o'flaherty o'gorman o'grady o'hair o'halloran o'hanlon o'hara o'hare o'hearn o'hern o'kane o'keefe o'keeffe o'kelley o'kelly o'laughlin o'leary o'malley o'mara o'meara o'neal o'neil o'neill o'quinn o'reilly o'rourke o'shea o'sullivan o'toole oak oakes oakey oakland oakley oaks oates oatman oats obannon obenshain ober oberdorf oberholtzer oberle oberlin oberman obermeyer obernier oberson obert obregon obrien obryan obryant ocampo occam ochs ochsner oconnell oconner oconnor oday oddo odell oden oder odierno odle odom odonnell odonoghue odorizzi odum oehler oehlert oelkers oertel oesterle oestreich oetken offutt ogata ogburn ogden ogg ogilvie ogle ogles oglesby ogrady ogren oh ohara ohare ohler ohlman ohlson ohm ohman ohmart ohrt oien ojala okada okamoto okane okafor okeefe okelly okey okimoto okonkwo okoro okoye okun olague olander olaughlin olberding olcott old olden oldenburg older oldfather oldfield oldham oldknow olds oldson oleary olewine olguin olin oliphant olivas olive oliveira oliver olivera oliveri oliverio olivier olivieri oller olli ollie ollis ollman olmedo olmo olmos olmstead olmsted olney olsen olson olsson olszewski oltman oltmanns olvera omalley omara omeara omohundro onderdonk oneal oneil oneill ong onley onorato onstott onufrey ooms oosten opalka opdyke opel openheimer opfer opheim opitz opp oppenheim oppenheimer opperman opps oracle oram oran orange oravec orbison orcutt ord ordonez ordway ore oreilly orem oren orendorff orenstein orick oriley oringer orkin orland orlandi orlando orleans orloff orlov orlowski ormiston ormond ormsbee ormsby orn olas orne ornstein oroark orona oropeza orourke orozco orr orrick orrill orrock orsborn orsi orsini ort orta ortega ortego orth ortiz ortlieb ortman ortmann ortner orton ortwein orvis orwig osborn osborne osbourn osbourne osburn oscar oscarson osgood oshaughnessy oshea osher oshima osier osinski oski osman osment osmond osmun osorio oss ossman ost oster osterberg osterhout osterloh osterman ostermann ostermeyer ostler ostlund ostrom ostrowski osullivan oswald oswalt otis otley otoole ott otte ottemann otten ottenbacher otter otterness otterson otteson ottinger ottley ottman otto ottum ouellet ouellette ouren ourso outcalt outland outlaw outman outten ouzts ovalle over overbay overbeck overbey overby overcash overdorf overfield overholt overholser overholtzer overlake overland overman overmire overmyer overs overstreet overton overturf oviatt ovitt owen owens owings owl owsley oxendine oxford oxley oxman oxner oyler ozaki ozawa ozbirn ozuna
    pabst pace pacey pach pacheco pacho pacholski pack packard packer packwood paden padgett padilla pardo padre padro padula paez pagan page pagel pagels pagenkopf pagett pagliaro pahl pahls paige paillet pain paine painter pair pais paisley palazzo palen palermo paley palmer palmieri palmino palmiter palmquist palo palomino palumbo pan panagiotopoulos panek panetta pang panico pankey pankow pankratz panna pannell pano panos pantano panter panton pantoja panzarella panzer paoletti paolini paolino paolo paolucci paone papa papadopoulos papageorge papaleo papandrea papas pape papen paper papesh papineau papke papp pappas paprocki paquette paquin par paradise paradis paragas paramo paramore parcell parcels pardo pare parent parente parenteau parents parham paris parise pariseau parish park parke parker parkes parkhill parkhurst parkin parkins parkinson parkman parks parlett parlin parman parmelee parmenter parmer parnell parodi parr parra parrent parrett parris parrish parrot parrott parry parsons partain partee parthasarathy partin partlow parton partridge pary paschal paschall pasco pascoe pascucci pascual pash pasha pashley pasillas pask paskell paskett pasko pasley pasquale pasquini pass passmore passon passons pastore pastor pastorius pata patane patch patchen pate patel patenaude pater paterno paterson pathak patience patino patman patnaude patnode paton patrick patridge pattee patten pattern patterson patti pattillo pattin pattinson pattison patton patty patz patzke paugh paul paula paulding pauley pauli pauline pauling paull paullin paulman paulo pauls paulsen paulson paulus pauly paustian pavel pavelka pavese pavia pavlick pavlik pavlov pavlovich pavon pawlak pawlicki pawlik pawlikowski pawloski pawlowski paxson paxton payan paye payne paynter payson payton paz pazzaglia pea peabody peace peach peacemaker peacock peagler peak peake peal peale pean peanut pear pearce pearcy pearl pearlman pearman pearsall pearson peart peasall pease peaslee peasley peat peavy peay pech peche peck peckham peckinpaugh pecora pecoraro peden pedersen pederson pedigo pedrazza pedraza pedigo pedro pedrosa pedroza peeble peebles peek peeke peel peeler peery peet peets peevey peevy pegg peggs pegues pehl peifer peirce peiser pekar pekarek pelchat pelczar pelekis pelham pelkey pell pella pellegrini pellegrino pelletier pelli pellicano pellicer pellman pello pellon pelosi peloso peltier pelton pelz pelzer pena penalosa penberthy pence pencook pendergast pendergraft pendergrass pendleton pene penfield peng penick penix penland penley penman penn penna pennell penner penney penniman penning pennington pennisi pennock penny penrod penrose pensinger penton pentz penwell peoples pepera pepin pepper peppers peppler peralta peraza percival percy perda perdue pereira perella perelman peres perez perfetto pergament perham peri perillo perin perini perkins perkinson perko perl perla perlberg perle perlman perlmutter perlo perlow perna pernell perni pero peron perona perotti perrault perreault perrella perret perrett perri perrie perrier perrin perrine perrino perrins perris perro perron perrone perrot perrotta perry perryman persad persaud pershing persico persinger person persons persson perterson pertl perugini peruski peruzzi pescatore pesch pesek pesina peska peskin pesnell pessoa pestana peter peterman petermann peters petersen peterson peth pethick pethtel petit petito petke petko peto petrauskas petrella petrelli petrello petrey petri petric petrich petrick petrie petrilla petrilli petrillo petrin petrini petrino petris petro petroff petrone petroni petroski petrosky petrosyan petrov petrovich petrowski petrucci petrucelli petrus petry petsch pett petta pettaway pettee pettegrew pettengill pettersen petterson pettey petteys petticrew pettiford pettigrew pettis pettit pettitt pettijohn pettus petty pettyjohn petz petzold pew pewe pewitt peyton pezold pfaff pfannenstiel pfarr pfau pfeffer pfeifer pfeiffer pfister pflaum pfleger pflug pfluger pfouts pfund pham phan phaneuf phares phariss pharr phegley phelan phelps phenix phifer philbin philbrick philbrook philibert philip philipp philippe philippi philips phillip phillippe phillipp phillips phillipson philo philpot philpott phinney phippen phipps phillipps phoenix phong phu phung piacentini piasecki piatkowski piatt piazza picard picardo picardie picasso piccinini piccione piccirillo picco piccolo piche picher pichardo pichler pichon pick pickard pickel pickens pickerel pickerill pickering pickett pickle pickles pickrel pickrell pickren pico picone picou pidcock piech piechocki piedmont piehl piekarz pieper pier pierce piercy pieri pierpont pierre pierro pierson pietila pietras pietri pietro pietrowski pietrzak pifer pigg piggatt piggott pigman pigott pike piland pilcher pile piles pilger pilgrim pilkinton pilkington pillai pillar piller pilling pillow pillsbury pilo pilotte pilson piltz pimentel pimienta pina pinard pinault pinchback pinchot pinckney pinder pine pineau pineda pinheiro pink pinkerton pinkham pinkley pinkney pinkston pinnell pinney pinnick pino pinon pinsky pinson pint pinter pinto pintz pinzon pio piotrowski pipe piper pipes pipkin pippen pippin piquette pirello pires pirie pirkl piro pirog pirone pirro pisa pisani pisano pisarek pisciotta pisco pistole piston pita pitkin pitman pitre pitstick pitt pittaluga pittard pittelko pitten pitter pittman pitts pitz pitzer piva pivotto pixley pizarro pizzano pizzella pizzo pizzuti pizzuto place placencia placide placke plageman plain plains plaisted plank planks plant plante plantes plaster plasters plat plate plath platner platt platte platter platz plautz player playfair playford plaza plemmons pless pletcher plett pleva plimpton pliner plinski plisko plock ploeger ploof ploss plotkin plotner plotsky plott plourde plowman plucker plue pluff plugge plum plumb plumber plumlee plumley plummer plump plumtree plunk plunkett pluskota pluta pluth plyler plymale plymire poage poarch poast poch poche pocklington pocock podesta podgorski podlesny podolsky podraza poe poehler poellnitz poeppel poffenbarger poggi poggie pogue pohl pohle pohlman pohlmann poindexter poirier poisson poitevint poitra poitras pokorny polak polanco poland polansky polderman pole poletti poley polhamus polhemus poli poling polish polito polizzi polk poll pollack pollak pollard polley pollick polling pollock polls polly polo polonsky polsen polson polston polyak pomerantz pomerleau pomeroy pommer pomona pompey pomponio pomroy ponce ponce de leon pond ponder pongo pons pontbriand ponte pontiff pontious pontius ponton pontz ponzio pool poole pooley poor poore poorman pope popek popelka popham popiel popik popkin poplin popp poppe poppel poppelwell poppen popper popple poppleton popplewell pops porath porcaro porch porcher poremba porras porro port portell porteous porter porterfield portillo portland portman portner portnoy porto portwood posa posada posch posey posner poss post postel postell poster postle postlethwait postlewait postma poston posusta potas potee poteet potenza potier potocki potsch pott potter potthoff pottinger potts poulin pouliot poulson poultney poulton pound pounders pounds poupart pourciau pouncy pousson povey powderly powell power powers poyner poynter poynter poynter poythress pozo prado prager prall pramuk prater prather pratley pratt prebble preble preciado prejean prendergast prentice prentiss presby prescott preslar presler presley presnell press pressler pressley pressman pressnall presson presswood preston presto prestridge presutto preuss prevatte prevett previte prevost prewett prewitt price prichard prickett priddy pride pridgen pridgeon pridmore prieble priest priester priestly prieto prigge prill prim primeau primeaux primm primo primrose primus prince princen prindle prine pring pringle prinkey prins printz prior prisk pritchard pritchett pritt probert proBST prochaska procopio proctor proffit proffitt profit profitt prohaska prokop pronk propes proper propheter propps propst prosser prothero prothro proud proudfoot proudlock proulx prout prouty provenance provence provencio provenzano provine provost prow prowell prowes prowse pruden prudhomme pruett pruitt pruneda pruner prunier prunty prusa pruss pryor przybylski przybysz psota ptacek ptak pubillucci puccetti pucci puccini puckett puda pudlo puente puentes puerto puff puffer pugh puglia pugliese puglisi puissegur pulaski pulido pulis pullen pulley pulliam pullin pullins pullman pullum pulman pulos puls pulser pulsifer pultz pulver pumford pumphrey punch purcell purchas purchase purdie purdom purdon purdue purdy purifoy purinton purkey purkiser purmort purnell purpura purrington purser purtle purvis pusey pushman puskar puskas putman putnam putney putt putter pyle pyles pyne pyper pyron
    quach quackenbush quadros quagliata quail qualls quam quan quandt quanstrom quant quarles quarnstrom quarrel quarton quartz quashie quast quattlebaum quay quayle queen queener queeney queensberry quesenberry quesada quesnel quest quick quickel quicker quicksall quigg quiggle quigley quill quillan quillen quillin quilling quilter quilty quimby quin quinlan quinn quinones quinonez quint quintana quintanilla quintero quintin quinto quinton quintus quirion quirk quiroga quiroz quisenberry quist quon
    raab raabe raasch rabago rabe rabel raber rabideau rabin rabinovitch rabinowitz rable rabon raborn rabun race racey rachel rachels racine rackley rackliffe radabaugh radcliff radcliffe raddatz radden rader radford radke radley radloff radney radomski rados radtke radway radzinski rae raether rafael raff raffael raffaelli rafferty raffety rafuse ragan rager ragg ragland ragle raglin ragone ragsdale rahaim rahm rahman rahn raider raiford rail railton raimondi raimondo rain raines rainey rainforth rainone rains rainwater raisch raisor raith raitz raj rajan rakes rakestraw rakow rakowski raleigh raley ralph ralston ram ramage ramalho rambadt ramberger rambo rambow ramirez ramon ramos ramp rampey rampulla ramsay ramsbottom ramsdell ramsden ramsey ramseyer ranalli ranallo rance ranch ranck rand randall randazzo randel randell randle randles randol randolph random randy ranes raney ranft rang range rangel ranger rank rankin rankins ranks ranney ranson ranum rao rapacz rapaport raper raphael rapier rapoport raposa raposo rapp rappaport rappa rappel rappold rasberry rasch rasche raschke rasco rascoe rasey rash rashid raska raskin rasmus rasmussen rasor rasp rassmussen ratcliff ratcliffe rath rathbone rathbun rathburn rathgeber rathjen rathke rathman rathmann rathmell ratliff ratner ratz ratzlaff rau rauch rauh raulston raum rauner raupp raus rausch rauscher rauscher rautenberg raven ravenel ravenscroft rawl rawles rawley rawlings rawlins rawlinson rawls rawson ray rayburn rayfield rayford rayl raymer raymond raymundo rayner raynes raynor raysor razo razor rea reach read reader reading ready reagan reagin real reale ream reamer reames reams reardon reas reaser reason reasoner reaves reavis reba rebecca rebeck rebel rebholz rebman recker record records rector red redd reddell redden reddic reddicks redding reddington reddy redfearn redfern redfield redford redick reding redinger redman redmon redmond redpath redwine reece reed reeder reedy reef reel reep rees reese reesor reeve reeves reffitt rega regan regehr reger register rego regnier rehak reardon rehberg rehder rehfeldt rehling rehm rehman rehmann rehn rehrig reich reichard reichardt reichart reiche reichel reichert reichle reichley reichlin reichman reichmann reid reidel reider reidy reif reifenstein reiff reifsnyder reigel reil reiley reilley reilly reim reiman reimann reimer reimers rein reina reinbold reincke reinders reinecke reineke reiner reiners reinert reinertsen reinertson reinfeld reinhard reinhardt reinhart reinhold reinholz reinicke reining reininger reinke reinken reinker reinking reinman reinsch reinstein reints reis reisdorf reiser reising reisinger reisman reiss reist reitan reiter reith reitz reitzer rejniak rekdahl relyea remeika remillard remington remley remmel remmers remmert rempel remus remy renard renas renaud renault rench rendall rendon rene reneau renegar renfro renfroe renfrow renick renier renken renna renne renner rennick rennie renning renninger reno renovato rensch renschner renslow rentaria renteria rentfrow renton rentscher rentschler rentz renz renzi reparaz repass repka repke replogle repp reppert repping reppond repta requena resch reschke resecker resendez resnick respress ressler restivo restrepo reszler retallick rethman retsch retter rettig retzer retzlaff reuben reusch reuss reuter reuther reutzel revell revells revera revere revilla revis rex rexroad rexrode rey reyburn reyes reynaga reynaldo reyna reynolds reynosa rhea rheaume rhee rhein rheingold rhett rhine rhinehart rhoades rhoads rhoda rhode rhoden rhodes rhody rhone rhoten rhoton rhudy rhyne rhyner riordan riall riba ribar ribble ribeiro ribera ricard ricardi ricardo ricci ricciardi ricciardelli riccio ricciuti rice rich richard richards richardson richart richburg richey richie richison richman richmond richter richterich rick rickard rickards rickel rickelman ricker rickert rickett ricketts ricks rickman rickner ricks ricky rico riddell ridenour riddles rideout rider ridge ridgeway ridgley ridgway riding ridings ridley ridpath riebe riebel rieck ried riedel rieder riedl rieger riehl riehle riehm rieken rieker riel rielly riemann riemer riemersma rienstra ries riese riesen rieser riess rietz rife rifer riffle rigby rigdon rigg riggins riggle riggles riggs righter rightmire rigley rigney rigo rigsbee rigsby riha riker riles riley rill rilling rimel rimer rimes rimmer rinaldi rinaldo rindal rinderknecht rine rinehart riner rines ring ringer ringle ringler ringo ringold ringquist ringrose ringstaff ringwald ringwalt ringwood rink rinker rinks rinn rinne rio riordan rios ripka ripley rippe rippel ripper ripperger rippetoe ripple rippy riquelme risch rise riser rish risk riskey risko risley risner rison risser rissler rissman rist rister ristow ritch ritchey ritchie riter rithmiller ritland ritnour ritt rittenhouse rittenour ritter ritterbusch rittman ritz ritzenthaler ritzert ritzman riva rivard rivas river rivera rivero rivers rives riviere rizzo roach roadcap roadman roads roady roam roan roane roark roath robb robbins robeck robenalt robeson roberson robert roberts robertson robertus robey robichaud robicheaux robidoux robillard robin robinett robinette robins robinson robison robitaille roble robledo robles robson roby roca rocca rocchio rocco rocha roche rochelle rochester rock rockefeller rocker rockey rockford rockhill rockhold rockwell rockwood rod rodda rodden roddenberry roddick roddy rode rodecker rodefeld roden rodenbaugh rodenberg roder roderick rodes rodger rodgers rodman rodney rodolph rodriquez rodriguez roe roebuck roeck roed roeder roehl roehrich roehrig roehrkasse roelofs roemer roemmich roen roepke roerig roesler roessler roeth roethler roever roff rogan rogel roger rogers rogerson rogge roggenkamp roggow roginski rogner rogoff rogowski rohan rohark rohde rohe roher rohlf rohlfing rohlfs rohls rohm rohn rohner rohr rohrbach rohrer rohrig rohrman rohrmann rohrs roitman rojas rojo roland rolando roldan rolek roles rolewicz rolf rolfe rolfs roll rolland rolle roller rollins rollison rollo rolph rolston roma romack romagnoli romain roman romani romaniello romano romans romas romberg romberger rome romeo romero romey romig romine rominger romito rommel romo rompf romrell romulus ronan ronda rondinone rondo rondon roney ronk ronne ronning ronquillo roof rook rooke rooker rookey rooks rookstool room rooney roop roorda roos roosa roose roosevelt root roote roots rope roper roque roques rosa rosales rosalie rosario rosati rosbrough rosch roscoe rose roseberry roseborough rosebrough rosebrock roseburg rosebush roseman rosen rosenau rosenbaum rosenberg rosenberger rosenblatt rosenbloom rosenblum rosendahl rosenfeld rosenfield rosengarten rosengren rosenkrantz rosenkranz rosenlund rosenow rosenquist rosenstein rosenthal rosenwinkel rosenzweig roser rosetti rosevear rosewell rosewood rosi rosier rosin rosinski rosko roskopf rosky rosner roso ross rossano rosser rossetti rossi rossignol rossini rossiter rossman rossmann rosso rossow rosson rost roster rostock rostow roszkowski rota rotella rotelli roten rotenberry roth rothbard rothberg rothchild rothe rothenberg rothenberger rother rothermel rothery rothfus rothfuss rothgeb rothlisberger rothman rothrock roths rothschild rothstein rothwell rotolo rotter rotunno rotz roudebush rouleau round roundtree roundy rountree rourk rourke rous rouse rouser roush rousseau roussel rousselle roussey roussos routh roux row rowan rowbottom rowe rowell rowen rower rowland rowlands rowles rowlett rowley rowse roy royal royall royals roybal royce royer royle royse royster royston rozell rozelle rozema rozier rozman rozycki ruane ruark rubalcava rubel ruben rubenstein ruberto rubi rubin rubino rubinstein rubio ruble rubright ruby rucci ruch ruck rucker ruckman rudd rudden rudder ruddy rude ruden ruderman rudge rudie rudiger rudin rudisill rudloff rudman rudnick rudnicki rudolf rudolph rudy rue rueckert rued ruede ruediger rueff rueger ruegg ruehle rueter ruether ruetz ruff ruffin ruffing ruffini ruffner ruffo rufus rugg ruggero ruggieri ruggiero ruggles ruhe ruhl ruhland ruhle ruhlen ruhlmann ruhm ruiz rule ruley rull rulli rullo rumage rumbaugh rumberger rumbold rumery rumfelt rumford rumley rummel rummell rummer rummy rump rumpf rumple rumsey runge runion runkel runkle runnels runner runyon ruocco ruoff ruopp rupe rupel rupert rupinski rupkey rupp ruppe ruppel ruppert rupple rupprecht ruprecht rury ruscitti ruse rush rushford rushing rushlow rushmore rushton rusk rusnak russ russel russell russi russin russo russom russon rust rustad rustin ruston rutan ruth rutherford ruthven rutkowski rutland rutledge rutledge rutten rutter rutz ruud ruxton ruyle ruzicka ryan ryals ryba rybarczyk rybicki rybka ryburn ryder rydberg rydell ryden ryder rye ryer ryerson ryker ryland rylander ryle rylee ryley ryman rymer rynders rynearson ryno ryo ryon ryser rystrom ryther ryun
    saad saavedra saba sabados sabatino sabbagh sabin sabine sabo sabol saborio sabourin sabo saccoccio sacco saccone sachs sack sackett sackrider sacks sade sadler sadowski saechao saeed saeger saenz saffer safford safier sage sager sagers sagraves sagstetter saha sahagun sahm sahr said sailer sailor sailors sainsbury saint saitta sakaguchi sakai sakamoto sakata sakowski saks sala salais salama salamanca salamone salas salazar salberg salcedo salcido saldana saldivar sale saleh salem salerno sales salgado saliba salida salido salinas salisbury salk salkeld sall sallas salle sallee saller sallie sallis salmon salmons salo salomon salomone salonen salsberry salsbury salsman salt salter salters saltzman salvador salvaggio salvato salvatore salvey salvia salvi salvino salzman salzmann sam samaniego samantha samara samarin sambor samek samford samilson sammon sammons samora sample samples sampley sampo sampson sams samson samuel samuels samuelson sanborn sanchez sand sandage sandahl sandberg sandefur sandell sanden sander sandercock sanders sanderson sandford sandidge sandifer sandin sandler sandlin sandman sandoval sandquist sandridge sands sandstrom sandusky sandvik sandwell sandy sane saner sanford sanger sangster sankey sanner sansom sansone sansouci sant santa santana santangelo santanna santiago santillan santini santo santoro santos santucci sanz sapanara saperstein sapienza sapp sappington sarabia saraceno saracino sarafin saravia sargent sargis sarkis sarkisian sarles sarno saro sarr sarrazin sarris sartain sartin sartor sartori sartorius sarver sas sasaki sass sasser sassman sater sather sato satterfield satterlee satterthwaite satterwhite sattler saturn sauble sauceda saucedo saucier sauer sauerbrei sauers sauerwein saul sauls saulsberry saulsbury saulter sault saults saunders saurer sauser sauter sautter sauvageau sauve savage savard savarese savarino savastano saver savery saville savin savino savitt savoie savory savoy sawicki sawyer sax saxe saxon saxton say saye sayer sayers sayles saylor saylors sayre sayres sbaiz scaggs scaglione scales scalia scally scammon scanlan scanlon scarborough scarbrough scarfone scaringi scarlett scarpelli scarpino scarpitti scatena scattergood scepanski schaaf schaal schaberg schacht schachter schack schad schade schadt schaefer schaeffer schaer schafer schaff schaffer schaffner schafhauser schaller schamber schamel schank schantz schanz schapira schapiro schardt scharf scharfenberg scharff scharnhorst scharpf scharr schatz schatzman schau schauer schauf schaufler schaum schaumburg schaupp schaus schave schechter scheel scheele scheer scheerer scheff scheffel scheffer scheffert scheffler scheib scheibe scheibel scheiber scheibler scheid scheidegger scheidel scheider scheidt scheier schell schellenberg scheller schelling schellinger schelper schema schempp schenck schendel schenk schenke schenkel schenker scheper schepers schepp schepper scher scherer scherf scherman schermer schermerhorn scherr scherrer schertz schertzer scherz scherzer schetz scheuer scheuerman scheuermann scheurer scheuring scheve schexnayder schiavone schick schickedanz schicker schickler schieber schiefelbein schieffer schiele schieman schiemann schier schierer schierman schiff schiffer schiffert schiffman schiffrin schilf schilke schill schiller schilling schillinger schillo schilz schimelpfenig schimmel schimmelpfennig schimpf schindel schindler schinkel schipper schippers schirm schirmer schiro schisler schlag schlagel schlager schlageter schlappi schlatter schlau schlauder schlegel schleich schleicher schleier schleifer schlemmer schlender schlenk schlenker schlesinger schleusner schley schlicht schlichter schlick schliebe schlieper schliesman schlink schlitter schloemer schloss schlosser schlotterback schlueter schlumpberger schlumpf schlund schlundt schluter schmahl schmalz schmaltz schmautz schmeckpeper schmeeckle schmelter schmelz schmelzer schmid schmidl schmidlin schmidt schmidgall schmied schmiedel schmieder schmitt schmitz schmoll schmucker schmucker schmutz schnabel schnack schnaidt schnake schnapp schnarr schneck schnee schneeberger schneid schneider schneiderman schneiders schneiter schnell schnellenberger schneller schnettler schnieders schnitger schnitker schnitz schnitzel schnitzer schnitzler schnorr schnur schnurr schober schoch schock schocker schodde schoen schoenbauer schoenberg schoenberger schoenborn schoeneman schoener schoenfeld schoenfelder schoenfeldt schoenheit schoenike schoening schoenleber schoenlein schoenrock schoenwald schoenwetter schoepf schoepke schoepp schoeppner schoessler schoettler schofield scholberg schold scholes scholl scholle schollenberger scholler scholten scholtes scholtz scholz schomaker schomberg schomburg schomer schommer schon schonberg schone schoneberg schoneman schoner schonfeld schonhoff schonlau schoolcraft schooler schooley schoolfield schoolman schoon schoonmaker schoonover schopf schopp schorn schorr schott schotten schottler schou schouw schrader schrag schrage schram schramm schrank schrantz schreck schreckengost schreffler schreiber schreier schreiner schrepel schrepfer schreurs schreyer schrichte schrick schrieber schrier schrimsher schripsema schrock schrode schroder schrodt schroeck schroeder schroer schroeter schroll schrom schronce schroth schroeder schrubbe schubach schubert schubring schuch schuchardt schuchart schuchman schuck schuckman schuda schueler schuelle schuelke schueller schueneman schuerman schuessler schuetz schuetze schuh schuhmacher schuhmann schuknecht schul schuldt schule schuler schulke schull schuller schulman schulmeister schulstad schult schulte schulten schultes schultheis schultheiss schultis schultz schultze schulz schulze schulze schumacher schuman schumann schumpert schunk schupp schuppe schur schurman schurmann schurr schuster schut schutt schutte schutter schutz schutzman schuyler schwab schwabe schwabenland schwager schwalb schwalbe schwalm schwan schwandt schwanke schwantes schwantz schwanz schwartz schwartzman schwartzkopf schwarz schwarze schwarzenegger schwarzkopf schwarzman schwarztrauber schwede schwedler schwegler schwegman schwehr schweigert schweigart schweiger schweikert schweinberger schweitzer schweizer schwemmer schwencke schwendeman schwendiman schwenk schwenke schwenker schwenn schwer schwerdt schwerdtfeger schwerin schwering schwert schwertfeger schwichtenberg schwiebert schwieger schwieterman schwind schwindt schwing schwinghammer schwingle schwinn schwinne schwint schwoerer sciacca scialabba sciandra sciarrino scibelli scicluna scimeca scinto scipio scobee scobey scofield scoggin scoggins scoles sconce sconyers scope scorza scot scott scotti scotton scouten scovel scovill scoville scow scowcroft scragg scranton scriber scribner scrimgeour scrimsher script scriven scrivener scrivner scroggin scroggins scroggs scrubb scruggs scudder scull scullen scully scurlock scurfield scurry scutero scutt seaberry seaborg seabright seabrook seabrooks seabury seager seagers seago seagraves seagrove seal seale sealey seals seamans seaman seamon seamons seams seamster seaney sear searcy searing searle searles searls sears searight sease seat seaton seats seaver seavers seavey seaward seay sebastian sebastiani seberger sebert sebree sebring seccomb sechrist seckel secord secoy secrest secrist seddon seder sedgwick sedlacek sedlak sedlar sedler sedlock sedore sedwick see seeber seed seedorf seeds seeger seegers seeley seelig seeliger seely seelye seeman seemann seery sees seese seevers sefchick sefcik segal segall segar segars segeda segelke seger segers segerson seggerman sego segovia segrest seguin segura seibel seibert seibold seidel seiden seidenberg seider seidman seidl seidler seifert seiffert seigler seigneur seiler seip seipel seis seiter seithel seitz seitzinger selby selden seldon self selig seliger seligman sell sella sellars selle selleck sellen seller sellers selles sellman sellner sells selman selmer selon selph selsor seltz seltzer selvig selway selwyn selzer semanko seman semeraro semler semmel semple semper sems sen sena senador senate sencer send sender senders sendra sénéchal senecal senft senger senior senk senko senn senne sennett sennott sensabaugh sensenig sentell senter senters sentman sentz seoane sepelak sepielli sepulveda sera serafin serafini serb serba serbin serda sere serena serengeti sereno serf sergent sergio serna serpa serra serrano serrat serrato serrett service servin servis sesler sesma sessions sesso sessor seter seth sether setliff seto setser settel settle settles setzer seufert sevakis sevdy seven sevens sever severa severance severe severin severino severn severns severs severson severt sevey sevier sevigny seville sevy sewak seward sewell sexauer sexsmith sexton seybert seybold seyfarth seyfried seymour seymoure sferrazza sgro sgroi shabazz shack shackelford shackelford shackleford shad shadburn shadduck shade shader shades shadle shadoan shadow shadrach shadwell shafer shaffer shaffner shaffstall shaft shafto shah shaheen shahid shain shake shakespear shakespeare shakin shaler shall shallcross shallenberger shaller shallow shambaugh shamblin shamblin shamblin shamey shan shanahan shand shands shane shaner shaneyfelt shanholtzer shanhouse shank shankle shanklin shanks shanley shannon shantz shapard shapiro shapley shappell sharar shard sharer shari sharif sharkey sharman sharon sharp sharpe sharper sharples sharpless sharpnack sharrard sharrer sharrett sharrow shartle shasteen shastid shattuck shauger shaughnessy shaul shaulis shaull shaum shaunessy shaver shavers shaw shawan shawgo shawhan shawley shawver shay shaya shaye shaylor shea sheahan shealy shear shearer shearin shearn shearon shears sheats sheckler shed shedd shedden shedrick sheen sheehan sheep sheer sheeran sheerin sheets sheffer sheffield sheffler shehan sheibley sheik sheikh sheil sheilds sheils shelburn shelburne shelby sheldon shelf shelfer shell shellabarger shellenberger sheller shelley shellhammer shellhorn shellman shells shelton shemanski shen shenk shenkel shenkle shennum shepard shepardson shephard shepherd shepley sheppard shepperd sheppherd sher sherard sherbahn sherbondy sherburne sherer sherfey sherffius sheridan sheriff sherin sherk sherley sherlock sherman shermyer sheron sherr sherrell sherrer sherrett sherrill sherrin sherring sherrington sherron sherry shertzer sherwin sherwood sherzer shesler shetland shetler shetterly shettle shetzer shevalier shevlin shew shewmake shewmaker shey shi shibley shick shidler shield shields shier shifflet shifflett shiflet shiflett shigley shilkett shill shiller shilliday shilling shillinger shillito shiloh shilts shim shima shimada shimek shimel shimer shimizu shimko shimmer shimmin shimp shin shina shinaberry shinabarger shinault shinaver shindler shine shiner shinholt shink shinkle shinn shinners shipley shipman shipp shippee shipper shippey shippy shiraki shire shireman shirer shires shirey shirk shirkey shirley shiro shirpke shirt shirts shive shively shivers shoaf shoap shoates shock shockey shockley shoe shoemake shoemaker shoemate shoen shoff shoffner shofner shogan shogren sholes sholty sholtis sholtz shomaker shonk shonkwiler shontz shook shoop shope shor shore shores shorey shorkey shorrock short shorter shortes shorthill shortridge shorts shortt shotts shotwell shough shoupe shoup shouse shout show showalter showe shower showers showler shown shows shradar shrader shramek shreck shreve shreves shrewbury shrewsbury shrier shrieve shrimplin shriver shroud shrouds shrout shroyer shrum shtulman shub shubert shuck shue shuey shuff shuffield shufflebarger shuffler shuford shugart shuh shulda shuler shulkin shull shuller shullman shulman shult shulte shultis shultz shulz shum shuma shumaker shuman shumar shumate shumberger shumer shumpert shumway shunk shuntich shuping shupp shur shure shurley shurlock shurtleff shurtliff shurtz shuster shute shutes shutler shutt shutter shuttlesworth shuttleworth shutts shutz shy shye sias sibbet sibbitt sibert sibley sibrel sicard sicher sichler siciliano sick sickafoose sickel sickels sicker sickler sickles sickman sickmeier sicks sicotte siddall sidders siddiqui siddle siddons sidebottom sidel sidener sider sideris siders sides sidhu sidle sidman sidney sidoti sidwell siebe siebel siebenthal sieber siebert siebold sieck siedel sieder siedler siefert siegel siegelman siegert siegfried siegler siegling siegman siegmann siegmund siegrist siekman sielaff sieler sieling siemens siemers sieminski siemon siemons sienkiewicz sieracki sierra sies siess sietsema sievers sievert sievertsen siffert sifford sigal sigala sigel sigerist sigh sigler sigman sigmon sigmund signor signore signorelli signori signorile sigrist sigurdson sikorski sikorsky silas silber silberberg silberman silbernagel silberstein silbert silcox siler silfies silva silveira silver silvera silverberg silveria silverio silverman silvernail silvers silversmith silverstein silverthorn silverwood silvester silvestre silvestri silvestro silvey silvia silvio silvis sim sima simanek simard simas simco simcoe simcox sime simek simeon simeone simeoni simer simerly simerson simes simington simino simkins simko simler simm simmel simmers simmon simmonds simmons simms simon simone simoneau simonetti simoni simonian simonic simonich simonini simonis simons simonsen simonson simonton simpkin simpkins simple simpson sims sinclair sindel sindelar sinden sindle sine siner sines sing singh single singletary singleton singley singmaster sink sinkhorn sinkler sinks sinn sinner sinnott sinor sipes siple sipp sippel sipple siracusa siragusa sire siringo sirianni sirico sirkin sirls sirois sisco sisk siskan sissel sisson sister sistrunk sitek sites sitler sitson sittig sittler sitton sitz sitzman siver siverly sivers siversen sivert sivertsen sivertson sivils sivley siwek six sixkiller sixt sixto sizer sizemore sjoberg sjodin sjogren sjoholm sjolund sjostrom skaggs skahan skala skalicky skalski skare skarupa skatrud skau skeen skeens skeete skeets skeggs skelley skelly skelton skemp skene skerrett skibinski skidmore skiff skillen skillern skillings skillman skinner skivington sklar sklenar skoda skog skogen skoglund skok skole skoller skonieczny skoog skow skowron skowronek skrobot skrzypek skubic skulina skull skuse sky skyberg skye skyles skypek slabaugh slaby slack slade sladek slagle slane slape slate slater slatkin slaton slatten slattery slatton slaughter slaven slavens slavin slavinsky slawson slay slayback slayden slaymaker slayton sleadd slebodnik sledd sledge sleek sleeper sleeth sleight slemons slentz slepian slesinger slevin sley slick slicker slider slifer sligh slight slighter slim slimp slinde slingland slinger slingerland slinkard slinker slipka slivka slizewski sloan sloane sloat sloboda slocum slocumb sloman slone slonaker slonecker sloop sloss slosser sloter slothower slott slotter slotterback slough slover slowey slowik slowinski sluder sluggett slusher sluss slusser slutz slutzky sly slye slyfield slyter smagacz smail small smalley smalling smalls smallwood smart smartt smedley smee smelser smeltz smeltzer smerek smeriglio smetana smethers smetzer smick smiddy smidt smigel smigielski smile smiler smiles smiley smith smither smitherman smithers smithhisler smithson smits smock smolen smolenski smolinski smolka smoll smothers smoyer smucker smukler smull smullen smurr smyth smythe snapp snar snarr snedden sneddon snedeker snedigar snediker sneed snelgrove snell snelling snellings snelson snider snipes snively snoddy snodgrass snoke snook snooks snouffer snow snowbarger snowball snowden snowdon snyder soal soap soares sobczak sobczyk sobel sober sobers sobieski sobol soboleski sobolewski sobota sobotka socha sockwell soder soderberg sodergren soderholm soderlund soderquist soderstrom sodowsky soehl soehnlein soergel soffel soffer sofia sogaard sohl sohn soileau sokol sokoll sokoloff sokolow sokolowski sol solano solar solari solberg soldan soldano soldo sole soledad solem solenberger soler soles soliday solis soliz soll soller solley sollid sollis solomon solomons solon solorio solorzano soloway solt soltau soltero soltis soltz solum somer somers somerset somerville sommer sommerfeld sommers sommerville somoza son sondag sonder sondergaard sonderman song songer sonia sonier sonnabend sonneborn sonnenberg sonnenschein sonnier sonntag sons soohoo sook soot soper sopko sopp sorber sorbo sorel sorensen sorenson sorg sorge sorger soria soriano sorice sorkin soroka sorrell sorrells sorrels sorrentino sorrels sosa sosebee sosnowski soto sotomayor sotelo soto soucie soucy souders soule soules souliere soukup sounders sour sours sousa soutar south southall southard southe souther southerland southern southerton southey southgate southward southwell southwick southworth sova sovel sovey sovine sowards sowden sowder sowders sowell sower sowers sowl sowle soyars soza space spicer spach spada spadafora spadafore spader spadoni spaeth spafford spagnuolo spahn spahr spaid spain spainhour spak spalding spall span spandau spang spangenberg spangler spanier spankie spann spanner spanos spano spar spargo spark sparkman sparks sparling sparr sparrow spatafora spates spath spatola spatz spaugh spaulding spayd spayth speaker speakman speaks spear spearing spearman spears speas speca speck specks spedden speed speedy speer speers spees speece spegal speicher speidel speight speights speir speirs spell spellman spells spelman spence spencer spendlove spengler spenny spensley spera sperber sperling spero sperry spessard speth spicer spickard spicker spickler spidel spidle spiegel spiegelman spieker spiekerman spielberg spieler spielman spielmann spier spiers spies spiker spikes spilker spillane spiller spillers spillman spina spindler spinks spinner spino spinosa spinoza spira spiridon spiro spitaleri spitz spitzer spivey spivack spivey splawn spleen splittgerber spoerri spoerl spolsky spong spoon spooner spoonhour spores spork sporr spotts spousta spradley spradlin spradling spragg spraggins spraggs sprague sprain spraker sprandel sprankle spratley spratlin spratt spray sprayberry sprecher spreen sprehe sprengel sprenger sprenkle sprigg spriggs spring springer springfield springman springs springstead springsteen springston sprinkel sprinkle sprinkles sprong sproul sproule sprouls sprout sprow sprowl sprowls spruell spruill spruiell sprunger spry spung spurgeon spurgin spurlin spurling spurlock spurney spurrier spyker squibb squier squiers squillace squire squires squyres sra sroka st clair stcyr stdenis stgeorge stgermain stjean stjohn stlaurent stlouis stmartin stonestreet stpierre stonge staab staats stacey stack stackhouse stacks stacy stadden stadel stadelman stadem staden stader stadler stadnik stadt stadtfeld stadtler staebler staeheli staff staffa staffen staffieri stafford staggs staggs stagner stahl stahle stahler stahlman stahly stahmer stahr staib staiger stainback staine staines stairett stake stakes stalcup stalder stale staley stalker stalkup stall stallard stallcup stalley stallings stallman stallone stalls stallworth stalnaker stalvey stam stamand stambaugh stamberger stamper stampfli stamps stan stanard stanberry stanbridge stanbro stanbrough stancil stanczyk standage stander standerfer standifer standish standley standridge stanek stanfield stanfill stanford stang stange stangel stanger stangle stanislav stankiewicz stanko stankus stanley stannard stansberry stansbury stansel stansell stansfield stanton stantz stanwood staple stapler staples stapleton stapp star starbird starbuck starcher stark starke starkey starkman starks starkweather starling starman starnes starr starrett start starts startz starzec stasik stasko stastny staszak state staten states statler staton stats stauffer staunton stauter stavely staver stavros stay stayner stayton stead steadman steagall stearn stearns steavenson stebbings stebbins stech stecher steck steckel stecker steckler steckman stedding stedman stedy steed steedley steedman steel steele steelman steen steenburg steenis steensma steep steeples steer steere steers steffen steffens steffensen steffes steffey stegall steger stegman stegmann stegner stehle stehlik stehly stehm steidel steidinger steiger steigerwald steigerwalt steil steimle stein steinbach steinbauer steinberg steinberger steinbock steinborn steinbrink steinbrueck steiner steinert steinfeld steinfeldt steinhauer steinhaus steinhardt steinike steininger steinke steinkamp steinker steinman steinmann steinmetz steinruck steins steinschneider steinway steitz stejskal stelfox stella stelle steller stellman stellwagen stelmach stem stembridge stemmer stemmle stempien stemple stenback stenberg stender stenehjem stengel stenger stenhouse stennett stenquist stenseth stenson stensrud stentz stepa stepan stepanek stepanian stepanoff stephan stephani stephans stephanus stephen stephens stephenson stepney stepp steppe stepper stephens sterba sterchi sterk stern sternberg sterne sterner sternfeld sterrett stersic stetler stetson stettler steuart steuben steuer steuernagel stevens stevenson steward stewart steyn sticka stickel stickelman stickels stickle stickler stickles stickley stickney sticksel stidham stiefel stieg stiegler stieglitz stiehl stieler stieneke stienecker stier stiers stiffler stiger stigers stiles still stilla stillman stillwagon stillwell stilson stiltner stilts stilwell stimac stimpson stimson stinchcomb stinchfield stine stinebaugh stiner stines stingley stinnett stinson stipa stipe stipes stirling stirn stirton stites stith stitt stitzel stiverson stivers stoakley stobaugh stobbe stock stockard stockbridge stockdale stockdell stockdill stockel stocker stockert stockham stockinger stockley stockman stockmeier stocks stockstill stockton stockwell stoddard stoddert stoecklein stoehr stoelting stoermer stoessel stoffer stoffel stoffels stoffregen stofko stogdill stogner stogsdill stohler stohr stoick stokeley stoker stokes stokke stokley stoldt stoler stoll stolle stoller stolp stolpe stolte stoltenberg stoltz stoltzfus stolz stolze stomberg stomp stone stonebraker stonebreaker stoneburner stonecipher stoneham stonehill stonehouse stoneking stoneman stoner stonestreet stoney stoops stopp stoppel stoppelman storer storey stork storm storms storrs storti storts stortz story stotler stotsenburg stott stotts stotz stoub stoudemire stouder stoudt stough stoughton stoup stout stoute stoutenburg stouter stoutner stoveken stovall stover stow stowe stowell stowers stoyer strachan strack stracke strader stradley stradling strahan strahler strahl strain straka straker straley strand strandberg strandlund strang strange stranger strasburg strasburger strassburg strassburger strasser strassman stratford strathman stratmann stratton straub straube strauch straus strauser strauss strausser straw strawbridge strawderman strawhorn strawmyer strawn strawser strayhorn strayton stream streams streater strebe strebel streb strecker street streeter streff strehlow streicher streiff streit streitmatter streitz strelow stremel stremmel stretch streu streuli stribbling stribling strick stricker strickland stricklen strickler stricklin strickling stride striegel striegler strietelmeier stripling strittmatter strobel stroble strode stroebel stroh strohl strohm strohman strohmeier strohmeyer strom stroman stromberg stromer stromme strommen strong stroop stroot strother strothers stroud stroup stroupe strout strow strowbridge strozier strub strube strubel struble struchen strucker strunk struthers struthoff struts stryker stuart stubb stubbe stubbings stubblefield stubbs stube stubenrauch stuber stubing stubler stuck stucke stuckert stuckey stucki stucky studdard studebaker studer studley studstill study stueber stueck stuecker stuehrk stuermer stuewe stufflebam stufflebean stuhl stuhldreher stuhlman stull stuller stultz stulz stum stumbo stumbaugh stumme stump stumpf stumph stumps stunkel stuntz stupak stupka stupp sturdevant sturdivant sturdy sturgeons sturges sturgill sturgis sturm sturtz sturz stutler stutsman stutt stutts stutz stutzman stuurman stuver styers styles stylianou suarez suber sublett sublette subramanian suber such suchan sucher suchocki suchy suckow suddath suddeth sudduth suder sudol suess suffern suffield sugar sugden sugg suggs sughrue sugrue suhr suiter suitor suites suk sukhia sullivan sully sulsberger sulser sultan sulzbach sulzberger sulzer sumerall sumerel sumlin summer summerfield summerford summerhill summerlin summers summersgill summerson summerville summey summit sumner sumpter sumrall sumrell sun sund sundberg sundby sundeen sundell sunderland sunderman sundquist sundstrom sung sunger suomi super supernaw surber surface surgent surprenant surratt surrency surrett surritte surry susa susan suski suskind susko susman susskind sussman sustaita sutcliffe suter sutherby sutherland sutherlin sutley sutliff sutphin suttell sutter sutterfield suttles sutton suydam suzuki svaan svatos svea svec sveen sveiven svendsen svenningsen svensson sverdlov svetlik svoboda swaby swackhamer swafford swaggart swaggerty swaim swain swainson swales swallow swam swami swan swanagan swanberg swander swanegan swaner swaney swangin swango swanigan swank swann swanner swanson swanston swanton swapp sward swards swaringen swart swarthout swartout swarts swartz swartzentruber swartzfager swartzmiller swartztrauber swasey swatosh swayne swayze swayzee swearer swearengen swearengin swearinger swearingen sweat sweatman sweatt swecker swede sweden swedberg swedlund sweeney sweeny sweeris sweet sweeten sweeter sweeting sweetland sweetman sweetser sweetsir sweetwood sweezy sweigart sweitzer swendsen sweney swensen swenson swensson sweny swetland swetman swetnam swett swick swickard swider swiderski swieringa swift swigart swigert swihart swindall swindell swindells swindle swindler swing swingle swingler swink swinney swint swisher swisshelm switzer swoap swofford swope sword swords swoveland swyers sy sybert sycamore sydnor sydow syed syers syfrett sykes sylvester sylvestre symes symonds symons synan syndor syphers sypherd syphrett syrett syvertsen syverson szabados szabo szalanski szalay szarek szatkowski szczepanski szczepaniak szczerba szczesny szczurek szczygiel sze szelag szeto szewczyk szilagyi szostak szot szuba szulc szumski szydlowski szymanski szymczak szymoniak szymkowiak
    tabb taber tabler taboada tabor tabora taborn tackett tackitt tadlock tafoya taft taggart tagliaferri tague tahir tai tailer taillon tait taite takacs takagi takahashi takamatsu takano takata takedatakeuchi takemoto takeshita taketa takeuchi talavera talbert talbot talbott talbutt taleb talent taliaferro talkington tall tallant tallent tallerico tallman tallon tally talmadge talmage talt talton tam tamayo tamburro tammaro tammen tamminga tampkins tan tanabe tanaka tandy tang tangen tanger tangle tangney tank tankard tanke tankersley tankesley tanksley tanner tannery tanney tannous tansky tantillo taylor taormina tapia tapley taplin tapp tappan tapper tapscott tarango tarantini tarantino tarbell tarbet tarbett tarbox tardo tardif tardiff targett tarleton tarlton tarn tarpley tarr tarrant tarrington tart tarte tarter tartt tarver tasker tassi tasso tassone tate tates tatham tatman tatom tatro tatum tauer taulbee taunton tavarez tavares tavel taveras taverna taylor tayman tayon taylor-brown taynton taylor-smith teachey teachout teague teal teale teamer teaney tear tearle teas teasdale tease teasley teater teats tebbe tebben tebbutt tebo techau tecklenburg tedder teddy tederick tedford tedrow teed teel teele teems teeny teer teesdale teeter teeters teets teeple teff tefft tegeler teger teig teigen teixeira tejada tejeda tejes telfer telford tello tell tellier templin temple templeman temples templeton ten tena tenaglia tenbrink tench tendler tenenbaum tener teneyck teng tenhagen tenhaaf tenhet tenhopen tennant tennenbaum tenner tenney tennies tennille tennis tennison tenny tennyson tenorio tentinger teodoro tepedino teper tepley tepper teran terbrock terhaar terhorst terhune terkelsen terpening terra terranova terrace terranella terrell terrenoire terriberry terribile terrier terrill terrio terrones terry tersigni terstegge terwilliger terzian tesch teske tesler tesmer tesoro tessier tessler tessman tessmer test testa tester testerman teston teter teti tetley tetlow tetrault tetreault tetrick tetro tettamanti tetterington tetzlaff teufel teutsch tevis tew tewell tewksbury texada texidor textor thacher thacker thackery thackston thaden thain thaler thalken thall thaller thames thane thanki tharp tharpe tharrington thatcher thaw thaxton thayer theobald thelen thelin theis theisen theiss thelen theobald theodorou theodorus theresa theriot theroux therrien theus theurer thevenin theye thibault thibeau thibeault thibodeau thibodeaux thiede thiel thiele thieleman thielen thielke thielman thieme thien thiene thieneman thier thieren thierolf thierry thies thiesen thiessen thigpen thill thimmesch thinnes thirdgill thissen thistle thistlethwaite thoma thoman thomas thomasen thomason thomasson thome thomen thomes thommes thompson thoms thomsen thomson thon thone thong thoren thorgersen thorgerson thorington thorkelson thorley thorman thormann thorn thornberry thornburg thornburgh thorne thornhill thornley thornsberry thornsbury thornton thorp thorpe thorsen thorsness thorson thorsrud thorsteinson thorstenson thrailkill thrash thrasher threadgill threewit threewitts threlfall threlkeld thresher thrift thrasher throop thrower thrupp thrush thruston thuesen thulin thum thuma thumb thummel thumm thune thurber thuringer thurlow thurman thurmond thurn thurner thurston thwaites thweatt thygesen tibbitts tibbles tibbetts tibbs tice tichenor tickle tickner ticknor tidewell tidy tiebout tiedeman tiedemann tiefenbach tiegen tiegs tieken tielke tielman tieman tiemann tienda tiernan tierney tierno tiers tieso tietjen tietjens tietz tietze tiffany tiffin tift tiger tigert tighe tigges tignor tijerina tilden tilford tilghman till tillar tillen tiller tillery tilles tilley tillie tillis tillman tillotson tillson tilton tim timani timberlake timblin timewell timken timm timme timmer timmerman timmermann timmins timmons timms timon timoney timothy timp timpano tims tincher tindal tindall tindell tinder tindle ting tingle tingley tingue tinker tinkham tinkle tinkler tinney tinnin tinoco tinsley tinti tippen tippens tippet tippett tippetts tippin tipping tippins tippit tippitt tipple tipps tipton tirado tirey tirpak tirrell tisch tischler tisdale tisdel tisdell tisher tishler tisman tissot tittle titman titone titus tjoflat tkach tkacz toader toale tobey tobias tobin tobler toby toch tocker tod todd todsen toe toedter toelle toensing toews toft tofte toigo tokarczyk tokarz tokash tokuda tolan toland tolar tolbert toledo tolen toler toles toliver toll tollaksen tolle tollefsen tollen toller tollerson tolleson tolliver tollman tolman tolson toltl tom toma toman tomasi tomasini tomaszewski tomb tomblin tombs tomczak tomczyk tome tomei tomek tomerlin tomes tomfohrde tomich tomko tomlen tomlin tomlinson tommasi tomory tompkin tompkins tompson toms tomson ton tone toner toney tong tongate tonge tonini tonk tonkin tonkinson tonks tonn tonne tonner tonsing tontz toohey took tooker toole toolen tooley toombs toomey toon toone tootell toothaker toothe toothman topf topinka topley topmiller topolski topp toppel topper toppert toppin topping topps torbert torbet torbett torchia tordoff torella torell torelli toren torez torian toribio torkelsen torkelson torrence torrens torrent torres torrey torrez torri torrie torrieri torrisi torso tortora tortorella tortorice torvik toscan toscano tosh toste tosten totaro toth totman totten totterdell tottle totty touchstone touchton tough touhey touhy toulson tounge toupin toups tourigny tourne tourtillott tourville tousignant toussaint tout tow towe tower towers towery towle towler towne towner townes townley towns townsend townsley towse towson toy toye toyer tozer trace tracey tracht trachtenberg trachtman tracy trader traeger trager trahan trahey trail traill train traina trainer trainor traiteur tramel tramell trammell trammel tramontana tramp trampe tran trana tranchina trang trank trankle transue trant trantham trapasso traphagan trapp trappier trasatti trask trathen trattner traub trauer traugott trauner trauson traut trautman trautmann trautwein trava travaglini travers traverse traverso travis trawick traxler trayham traylor traynor treacy treadaway treadway treadwell treanor treasure treat trebes trebilcock trecker treder tredway treece trees trefethen treffry trefz trego treharne treiber treichel treichler treinen trejo treloar tremaine tremayne tremble tremblay tremblett trementozzi treml tremper trenary trench trenda trenholm trenkamp trent trente trenton trepanier treptow trescott tress tressler trethewey trettin tretter treu trevino trevisan trevithick trevor trevorrow trew trewhitt trewin treworgy trezise triana triano triantafyllou tribbett tribbey tribble trice trick tricker trickett trickey triebwasser triemstra trier triest trigg triggs triglia trigo trillo trim trimarco trimble trimboli trimborn trimm trimmer trimnell trimpe trimper trinder trindle trine trinidad trinity trinkaus trinkle trinkler trinter trio triola triolo tripodi tripp trippe trippel tripplett trippett trips triska trissel tristram tritle tritt tritz trobridge troche trodden troester troiano trojan trojanowski troje trollinger trombetta trombla tromble trombley trombly trompeter troncoso trone tronnes troost tropf tropp tross trost trostle trotter troubetzkoy trough troughton troumbley trounce troup troupe trousdell trousdail troutt troutz trover trow trowbridge trowell trower troxell troyer troy troyer trubey truby truckenbrod truckenmiller trudeau trudel trudell trudgen trudgian true trueblood truehart truelove trueman truesdale truesdell truex truffaut truitt trujillo trull trulock trulson truluck truman trumble trumbull trumka trump trumper trumpp trundle trunnell trunzo truong trupiano trupp truscelli truschke truscott truskett trusler truslow truss trussell truttman truxal truxton trygg tryon tryon trzcinski tsai tsang tsao tschanz tschida tschirhart tschopp tschudi tse tseng tsoi tsuchiya tsuda tsuji tsukamoto tsumura tsunoda tsutsui tu tubb tubbs tubby tubman tucker tuckerman tuckett tuckness tucknott tudor tuey tufano tuff tuffield tuffley tuffs tuffy tuft tufts tugend tuggle tugwell tuhy tuite tuke tukey tulak tulia tulley tullis tulloch tullos tulloss tully tuma tumbarello tumblety tumblin tumey tumlin tumlinson tummel tummons tumulty tuna tune tuner tung tungate tunison tunnell tunnel tunney tunstall tunstead tuohy tuomala tuomi tuominen tupman tupp tupper turbeville turbiville turck turco turcotte turczynski turek turell turetzky turgeon turk turkel turkelson turkington turknett turley turman turnage turnbaugh turnbo turnbow turnbull turner turney turnidge turnipseed turnley turnmire turnquist turpen turpin turrell turri turrill turrin tursi turtle turton turvey tuscano tuschhoff tusk tuska tussey tussing tuteur tuthill tuton tutt tuttle tutwiler tuxford tuxhorn tuyet tuzo tvedt tveit twaddell twaddle tweed tweedie tweedy twenge tweten twichell twidwell twiford twigg twiggs twilliger twinam twining twiss twitchell twohey twohig twombly twomey twyman tyack tyburski tye tyers tyler tylka tylutki tymon tynan tyndall tyne tyner tynes type tyree tyrell tyrie tyrol tyrone tyrrell tyson tyus
    ubaldo uballe ubiles udel udell udall ude udelhoven udoff uecker uebel uehling ufford ufkes ugolini uhl uhland uhlenhopp uhlenkamp uhlenkott uhler uhlir uhlman uhlmann uhrich uhrig uhrin uibel uittenbogaard ujcich ukrop ulan ulanski ulbricht ulch ulery ulian ulibarri ulick ulich ulis ullery ullman ullmann ulloa ullom ullrich ulm ulman ulmer ulrey ulrich ulrick ulshafer ulshofer ulvestad umansky umbarger umbaugh umbehocker umbenhauer umber umberger umstead unbehagen underdown underhill underkoffler underwood ung ungar unger ungerer ungerleider ungerman ungethum unruh unseld unser unsicker unterburger unterman untermeyer unterseher untiedt untz upchurch updike updyke upham upholt upland upperman uppington upshaw upson uptegraft uptegraff upthegrove upton uranga uran uranius urbain urban urbanek urbaniak urbanik urbano urbanski urben urbin urbina urchin urdang urea ureda urek uren uribe urich urie urish urquhart urquidez urrea urrutia urry ursillo urso ursu ury uselton ushery usher usrey usry ussery uselton utah utcht utech utecht utgard utley utnehmer utrecht utsey utt utter utterback uttermark utting utz utzman uvalle uy uyeda uyemura uyeno uzzell uzzo
    vacca vaccarello vaccari vaccaro vacek vachon vaclavik vaden vader vadnais vail vaile vaillancourt valade valades valadez valdez valdillez valdivia vale valen valencia valencourt valenta valente valenti valentin valentine valentini valentino valenzuela valer valera valerian valerie valerio valerius valero vales valey valiente valin valiquette valk valke valla valladares vallance valle vallejo valliere vallone valls valois valverde van vanaken vanallen vanalstine vanalstyne vanaman vanarsdale vanatta vanburen vance vancil vancleave vancourt vancuren vandenberg vandenbergh vandenberghe vandenbos vandenburg vandegrift vandekerkhove vandemark vandenheuvel vandeputte vanderbilt vanderpool vandervoort vanderwal vanderwerf vanderwoude vandeusen vandeventer vandiver vandyck vandyke vandyne vane vanek vaneman vanepps vanmeter vann vanna vannatta vanness vannest vannoy vanpelt vanriper vansickle vanslyke vanwagenen vanwert vanwinkle vanyo varano varela vargas vargo varian varner varney varnon varnum varon varona varozza varriale varrone vasconcelos vasquez vass vassallo vassar vassel vasser vassey vastola vatcher vaughan vaughn vaughns vaught vaupel vautour vavra vawter vazquez veach veader veal veale vealey veasey veatch veazey vecchione vecchio vecellio veda vedder vega vegan vegas veglia vehorn veiga veil veilleux veit veith velarde velasco velasquez velazquez veldhuis veldkamp veldre veldt velez velie vella velleman vellone vellucci velma velo veloz veltman velton velTri veltri velzy vena venable venables vendetti venditti venegas venema vener veneri veness venetian venezia veneziano venezio venga venice venier venneri venning veno venrick vensel venson venters ventimiglia vento ventola ventre ventrella ventresca ventress ventura venturi venturini venus veon ver verba verbeck verbeek verberg verble verboom verbrugge verburg vercoe verde verdell verden verderber verdi verdier verdin verdon verdoorn verdugo verduin verdun verduzco vereen veren vergara verges verhalen verheecke verheyen verhoef verhoeven verkamp verkerk verkuilen verlinden vermillion vermilye vermilya vermilyea vermont verna vernam vernon vernier verno vernor veronica verrastro verrelli verret verrett verri verrill verrilli verro versace verschoor verser versluis verstraete vert vertrees vertz verville verwey verwyst vesely vesey vespa vesper vess vessel vessels vesser vest vestal vester vestergaard vests veterano veth vetsch vetter vetterli vettraino veum veverka vey veysey vezina via viale viana vianna viars viator vibbert vicari vicario vicars vicary vice vicente vick vickerman vickers vickery vickrey vicks victor victoria victors victory vidal vidales viddal video vidmar vidrine vidu vidi vidya vieira viel vielma vien vienna viens vier vierck viereck vierling vierra viers vieth viets vietti vietze vig vigeant vigil viglione vigna vigneault vignola vignone vigo vigus vik viking vilandre vilar vilas vile viles villa villafane villagomez villalobos villalpando villalva villani villano villanueva villar villareal villarreal villasenor villatoro villaverde villella villeneuve villegas villines villnave villotti villegas vilmain vilo viloria vincent vincenti vinci vindel vine vineberg viner vines vinet vineyard vining vinkler vink vinson vint vinter vintson viola violante violette viotti vipond viramontes viray vire viren virga virgil virgin virgo virk virola vis visalli visaya vischer visconti visger vish viscusi visser vistuba vita vitale vitali vitalo vitelli vitello vititoe vitkauskas vitko vitale vito vitoria vitous vitrella vitto vittorio vittum vitulli vitz vitzthum viva vivaldi vivanco vivar vivas vivenzio viveros vives vivian viviani viviano vivier vivion vivo vizard vizcaino vizena vizina vizthum vlad vlachos vlach vlahos vlahovich vlasak vlasek vogel vogelaar vogele vogelsang vogelsong vogen vogeley vogelman vogelpohl vogels vogen voght vogl vogler vogt vohs voice voight voigt voit vokoun voland volberding volbrecht volck vold volden volk volkel volker volkerts volkmann volkmar volkmer volkmann volkner volland vollenweider vollmar vollmer vollrath volpe volpi volpone volte volz vomacka von vonbehren vonbergen voncanon vondebur vondenberg vonderhaar vonderheide vondersaar vondra vondrak voneida vonfeldt vonhof vonk vonnahme vonnegut voss vos vosburg vosburgh vose voshell vosler vossler vossoughi votaw vote voter votes voth votruba vought vouri vouros vowell vowles voyles vozzo vrabel vrablik vrana vranes vrba vrbka vredenburg vreeken vroman vroom vrooman vu vuillemot vukovich vullo vuolo vuong vyas vyse
    waack waag waalkes waara wabasha wacek wach wachholz wachowski wachs wachsmuth wachtel wachter wack wacker wackerman waddell waddington waddle waddy wade wadkins wadleigh wadley wadlow wadsworth waechter waelter waer waers wagar wage wagener wagers wages wagg waggamon waggoner wagner wagoner wagstaff wahl wahlberg wahle wahlen wahler wahlers wahlgren wahlin wahlquist wahlstrom wahlund wahn wahr waibel waisman wait waite waiter waiters waites waitkus waitman waits wake wakefield wakeford wakeley wakeling wakeman waker wakley walburn walch walcher walck walcott walczak wald waldbillig walde waldeck walden walder waldman waldo waldon waldorf waldrep waldrip waldrop waldron waldschmidt waldvogel waldwin wale wales walgreen walk walke walker walkley walko walkowiak walkup wall wallace wallach wallen wallender wallenfang waller wallick wallin walling wallinger wallington wallis wallman wallner wallo walloch wallower wallrich walls wallwork walmsley waln walp walpole walquist walradt walrath walrod walrond walroth walsch walser walsh walstad walsten walston walt walter walters walterscheid walthall walther walthers walthour waltman walton waltrip walts waltz waltzer walworth walz wambach wambold wambolt wambsganss wamester wamhoff wampler wamsley wan wanamaker wand wandel wandell wander wanderer wanders wandless wandling wandmaker wandrei wands wang wangemann wangen wanger wangerin wangler wanless wanamaker wann wannamaker wannemaker wanner wansley wantland wantz wanzer wapp waples warack warburton ward warden warder wardlaw wardle wardlow wardrop wardwell ware wareham warehime warfel warfield warford wargo warhurst waring wark warkentin warley warlick warmack warman warmbrodt warmke warmoth warmuth warne warnecke warner warnick warning warnke warnock warren warrick warriner warrington warrior warsaw warshaw warsing warthan warthen wartman warton warwick wascher wasco wascom wascomb wasden wash washburn washer washington washko wasilewski wasinger waskewicz wasko waskowski wasley wasmuth wasniewski wass wassel wassell wasser wasserberg wasserman wassermann wassing wasson waste watamura watanabe watchman waterbury waterhouse waterloo waterman waters waterson waterston waterworth watford wathan wathen watkins watkinson watley watling watne watring watrous watry watson watt watters watterson watton watts watwood waugh waupsh wauson wax waxman way waybright waychoff waye wayland wayman waymire wayne waynick wayson wayt wead weagley weakland weakley weaks wean wear wearing wears weary wease weast weatherall weatherbee weatherby weatherford weatherhead weatherholt weatherington weatherly weatherman weathers weathersby weatherspoon weatherwax weaver webb webber weber webster weck wecker weckerly weckesser weddell weddle wedeking wedel wedell wedemeyer wedertz wedge wedgwood wedig wedin wedler wedman wedow weed weeden weedman weeds weekes weekley weekly weeks weems weers wees weese weesner weetman wegman wegmann wegner wegrzyn wehage wehde wehe wehinger wehle wehler wehling wehmeier wehmeyer wehner wehr wehrle wehrli wehrly wehrman wehrmann weibel weible weichel weichman weicker weida weide weidel weideman weidemann weidenbach weidenfeller weidenhammer weider weidert weidinger weidler weidman weidmann weidner weier weigel weigand weigandt weigel weight weightman weigle weigold weihs weik weikel weikert weil weiler weimer wein weinberg weinberger weiner weinert weinfeld weingart weingarten weingartner weinhardt weinhart weinig weininger weinkauf weinman weinmann weinreb weinreich weinrich weins weinstein weinstock weintrob weinzirl weir weirich weis weisberg weisbrod weise weisel weisenberg weiser weishar weisheit weishaar weishaupt weisinger weiskopf weisman weismann weisner weiss weissenbach weisser weissman weissmann weisz weit weitekamp weiter weitkamp weitman weitzenfeld weitz weitzel weitzman welborn welbourne welburn welch welcome weld welden welder weldon weldy welfel welford welge welk welke welker well wellborn wellcome welle wellen weller welles welling wellington welliver wellman wellmeier wellner wells wellwood welp welsch welser welsh welsheimer welsher welson welte welter welton weltz welty weltzin wemlinger wemmer wemp wemple wen wenberg wenck wend wendel wendell wender wendorf wendland wendlandt wendler wendling wendorff wendt weng wengel wenger wengert wengler weniger wenk wenke wenker wenman wenn wennberg wenner wenning wenninger wenrich wensel wensley wensman went wenthe wentland wentling wentworth wentz wentzel wentzell wentzlaff wenz wenzel wenzinger wenzl wenzlaff weppler werb werbel werber werda werdein werder werfel wergin werk werkheiser werkman werle werley werling wermers wermuth wernau werner wernert wernette werney wernick wernicke werning wernli wernsing werre werry wersal werth wertheim wertheimer werther werthman wertz wertzberger werz wesche weseloh weseman weser wesley wesner wesolowski wessel wessell wessels wessinger wessling wessman wessner wesson west westall westberg westbrook westbrooks westbury westby westcott wester westerberg westerdale westerfield westergaard westergren westerhoff westerlund westerman westermann western westervelt westfall westfield westgate westhoff westin westing westlake westland westling westlund westman westmoreland weston westover westphal westra westrich westrick westrom westveer westwood wetherbee wetherby wetherell wetherill wethern wetmore wetrich wetsel wessel wetstein wettengel wetter wetterau wettering wetterman wetters wettig wettrich wettstein wetzel wetzig wetzler wetzstein wever weyer weyers weygand weygandt weyland weymouth weyrauch whalen whaley whalin whallon wham whaples wharry wharton whatley whatmough whealy wheat wheatcraft wheatley wheaton wheeler wheeless wheelock wheels wheelwright whelan wheless whelihan whelpley whetstone whetsell whetzel whicker whidden whiddon whigham whiley whipkey whipp whippet whipple whirley whirry whisenant whisenhunt whisman whisnant whisler whisman whisenhunt whistler whit whitacre whitaker whitbeck whitbred whitby whitcomb white whiteaker whitecotton whitefoot whitehair whitehead whitehill whitehouse whitehurst whitelaw whiteman whiteness whitenack whiter whitesell whiteside whitesides whitewater whitfield whitford whiting whitledge whitleather whitley whitlock whitlow whitman whitmarsh whitmer whitmire whitmore whitmyer whitnah whitnall whitner whitney whitsell whitsitt whitson whitt whittaker whitted whittemore whitten whittenberg whittenburg whitter whittet whittier whittlesey whitton whittredge whitty whitwell whitworth whorton whybark whyte wible wichert wichman wichmann wick wicka wickam wicke wickel wicken wickenheiser wicker wickersham wickersham wickert wickes wickham wicking wickizer wickland wickliffe wickline wicklund wickman wicks wickstrom wickware wickwire widdicombe widdifield widdison widdoes widdowson wide wider widener widerman widger widhalm widick widmaier widman widmann widmar widmer widmeyer widner widowfield widrick widrig wieand wiebe wiebel wiebelhaus wieber wieboldt wiech wiechert wiechman wiechmann wieck wiecking wiedemann wiedenhoeft wiedenman wieder wiederkehr wiederholt wiederman wiedermann wiederspan wiedman wiedmann wiedmer wiedner wiedrick wiegand wiege wiegel wiegers wiegert wiegman wiegmann wiehl wiek wieland wieler wien wieneke wiener wieners wienke wiens wienstroer wier wierda wierenga wieringa wierman wies wiese wiesel wiesen wieser wiesinger wiesman wiesmann wiesner wiess wiest wieting wietzke wiford wigal wigand wigant wigdahl wigfall wigfield wigg wigger wiggers wiggin wigginton wiggins wigglesworth wigginton wiggs wight wightman wigle wigley wigmore wigner wigton wike wikel wiker wiland wilbanks wilber wilbern wilbert wilborn wilbourn wilbourne wilbur wilburn wilcher wilcke wilcock wilcocks wilcockson wilcott wilcox wilcoxon wilcoxson wilcutt wilczek wild wilda wilday wilde wilden wilder wilderman wildermuth wildes wilding wildman wilds wildt wildy wile wileman wilen wiles wiley wilfong wilford wilfred wilgus wilharm wilhelm wilhelmi wilhelms wilhelmsen wilhite wilhoit wilhoite wilk wilke wilken wilkens wilkerson wilkes wilkey wilkie wilkin wilkins wilkinson wilkom wilkoski wilks will willa willard willbanks willcock willcocks willcox wille willem willems willemsen willen willenborg willenburg willer willers willes willett willetts willey willford willhite willhoit williams williamson williby willick willie williford willig willighan williman willing willingham willings willis willison willits willman willmann willmarth willmer willmon willmore willmott willms willoughby willow willows wills willson willyard wilmarth wilmer wilmeth wilmore wilmot wilmoth wilms wilsey wilshire wilson wilt wilton wiltse wiltsey wiltshire wilty wily wilz wimberley wimberly wimble wimbush wimer wimmer wimp wimple wimpy winans winberg winbigler winborne winburn winchell winchester winckler wind windell winder winders windham windhorst windisch windle windmiller windom windowmaker windrow winds windsor wine winebarger winebrenner winecoff winegar wineinger wineland wineman winer wines winfield winford winfree winfrey wing wingard wingate winge wingen wengerter wingert wingfield wingle wingler wingo wingrove winick winik wininger wink winke winkel winkelman winkelmann winkels winker winkfield winkie winkle winkler winkles winkley winkowski winks winland winlow winn winne winner winnick winninger winningham winninger winnis winograd winokur winship winslett winslow winson winsor winstead winston wint winte winter winterbottom winterburn winterer winterhalter wintermute winternitz winters winterstein winterton winther wintle winton wintz winyard wipf wippel wipperfurth wipperman wipple wirick wirig wiring wirkkala wirt wirth wirths wirtz wisbey wischer wiscomb wiscombe wiscott wisdom wise wisecarver wisehart wiseman wisenbaker wiser wishart wishon wisker wiskirchen wisler wisman wismer wisner wisneski wisniewski wisnoski wisor wiss wissinger wissler wissman wissmann wissner wiswell witbeck witcher witcombe witek withee witherell witherington witherite witherow withers witherspoon withrow witkowski witman witmer witmeyer witt witta witte wittek witteman witten wittenauer wittenberg wittenberger wittenborn witter witthoft wittig witting wittington wittke wittkop wittman wittmann wittmer wittnebel wittrock witts wittstruck wittwer witucki witz witzel witzke witzman wix wixon wixom wixson wlodarczyk wlodarski woberg wobig wocher woddell wofford wogoman wohlers wohlfahrt wohlgemuth wohlrab wohltman wohrle woitas woitel wojciechowski wojcik wojdyla wojnar wojtanowski wojtas wojtkowiak wojtowicz wolak wolanski wolaver wolbert wolcott wold wolden woldridge woldt wolever wolf wolfe wolfel wolfenbarger wolfer wolfert wolff wolfgram wolfinger wolford wolfram wolfrum wolfsberger wolfson wolgast wolgemuth wolk wolke wolken wolkoff woll wollam wolle wollenberg woller wollert wollin wollman wollmann wollner wollum wolman woloszyn wolpe wolpert wolsey wolski wolstenholme wolt wolter wolters woltjer woltman woltz wolverton wolvington wolz womack womacks woman womble wombles womeldorff womer won wonder wonderlich wonderly wonders wong wongs wood woodall woodard woodberry woodbridge woodburn woodbury woodcock wooddell wooddy woodell wooden woodfin woodford woodham woodhams woodhead woodhouse woodhull woodie woodin wooding woodke woodle woodley woodman woodmansee woodring woodroe woodroff woodroffe woodrome woodroof woodrough woodrow woodruff woods woodside woodson woodstock woodward woodworth woody woodyard woofter wookey wool woolard woolbright woolcock woolcott wooldridge woolery wooley woolf woolfolk woolford woolfson woolhether woolington woollen woolley woolman woolnough woolridge woolsey woolson woolston woolum woolverton woolwine woolworth woon wooten wooton wootten wootton worcester word worden wordlaw worel work workizer workman works worl worland worley worm worman wormley worms wormser wormwood worner worrall worrell worrick worrilow worsham worsley worst worster worswick wort worth worthen worthey wortham worthing worthington worthley worthy wortman worts wortz wos wotring wotton woyciechowski woyke woytek woytowich wozniak wragg wrangell wrather wray wrede wren wrench wrenn wresinski wright wrightman wrigley wriska wriston writ write writson wrobel wroblewski wrong wronka wroth wroten wruck wry wucherpfennig wuebben wuest wulf wulff wulfing wullschleger wunder wunderle wunderli wunderlich wunsch wurl wurm wurschmidt wurst wurster wurtz wurtzbacher wurtzel wurzbacher wurzburg wurzel wust wuth wutz wyant wyatt wyble wych wyche wyckoff wyer wyers wyeth wygal wykoff wyland wyles wyley wylie wyllie wylly wyman wymer wymore wynder wyne wynegar wynes wynia wynkoop wynn wynne wynns wyns wynton wyre wyrick wysong wysocki wyss wythe wyvell
    xavier ximenes xiong xu yacavone yack yackel yackley yaconis yacono yacovone yacubian yaddeau yaden yadon yaeger yaffe yager yaggy yahn yahnke yahraus yaillen yakel yaker yakim yakima yalowitz yamada yamagata yamaguchi yamamoto yamanaka yamane yamasaki yamashita yamato yamauchi yamazaki yancey yancy yanda yandell yandle yang yank yankee yankey yankowski yanko yannone yanosik yans yant yantes yantis yantz yap yarber yarberry yarborough yarbro yarbrough yard yardley yarger yarian yaris yarkony yarling yarmoluk yarnall yarnell yarno yaroch yarrington yarrow yarter yarwood yashar yaskowiak yasuda yates yauch yaun yaw yawger yawn yaworski ybarra yea yeager yeagley yeakle yeaman yeamans yearby yeargain yeargin yearick yearley yearling yearout yearsley yearwood yeary yeates yeatman yeaton yeatts yeazel yeazell yeck yeder yee yeh yeiter yeldell yellen yellow yellowish yelverton yen yenter yeo yeoman yeomans yepez yerby yergeau yerger yerkes yerkey yerman yerxa yeska yetman yetter yetz yezzi yi yim yin ying yingling yingst yip ylinen yoachum yoakum yoast yocham yochem yochim yochum yocom yocum yoder yoest yoger yoho yohe yohn yohner yoke yokel yoker yokley yokum yolton yonce yonts yontz yoo yoon yoos yopp yordy york yorke yorks yoshida yoshikawa yoshimoto yoshimura yoshinaga yoshino yost yother yotter youell youhas youker youmans younce young youngblood youngen younger younghusband youngkin younglove youngman youngquist youngs younk younker younkin yount younts yountz yourd yourk yow yowell yoxall yu yuan yudkin yue yuen yuhas yuhasz yule yum yun yung yunker yuran yurechko yurick yurik yurk yurko yurkovich yurus yuskis yust yutzy yzaguirre
    zabel zabinski zabka zablocki zaborowski zaborski zabriskie zabroski zaccaria zaccaro zach zacharias zachary zacheis zacher zachery zachman zachow zachry zack zackery zacks zadeh zadnik zadorozny zadra zafar zaffino zagar zager zagorski zagorsky zahara zaharias zaher zahler zahn zahner zahnter zahradnik zahuranec zaid zaidman zaiger zaiman zaino zais zajac zajacek zajackowski zajdel zajicek zak zakaib zakarian zakowski zakrewski zakrzewski zaldivar zaleski zalewski zalman zalusky zam zamani zamarripa zambito zambon zamboni zambrano zamora zampano zampella zampieri zampini zander zanders zandi zandt zane zaner zang zanger zanghi zani zanini zank zanke zanker zann zanner zanni zanno zanolli zanoni zanotti zant zanto zantow zapata zapf zapinski zapolski zapp zappa zappala zappia zara zarate zaragoza zarazua zarbock zarcone zaremba zarick zarillo zarin zarlengo zarling zarnoch zarnowski zaro zaroff zaruba zarzycki zasada zaslavsky zaslow zastro zastrow zatarain zatezalo zator zatowski zatsick zaugg zaun zauner zavala zavala-garcia zavatsky zavodny zawacki zawada zawadzki zawislak zawistowski zawodniak zaworski zay zayac zayas zayicek zaykowski zazra zbikowski zbudovski zdebski zdunek zduniak zdunich zebrowski zech zeck zecker zedaker zediker zedler zee zeeb zeek zeeman zega zegers zeglen zeh zehnder zehner zehr zehring zeiders zeigler zeilman zeilstra zeimer zeiner zeis zeise zeisel zeiser zeisler zeiss zeisset zeitler zeitlin zeitz zelaya zelden zeldes zeleznik zelinski zelinsky zell zella zeller zellers zellman zellmer zellner zello zelm zelma zelman zelnick zelnik zelt zeltman zeltner zemaitis zeman zemanek zemantic zemba zembrodt zemke zemlicka zemlik zempel zen zender zenger zengler zeni zenisek zenk zenke zenker zenn zenner zeno zens zent zenter zentner zenz zepeda zepf zepp zeppelin zerba zerbe zerby zercher zerfas zerfoss zerger zeringue zerkel zerkle zerlin zermeno zern zerr zettel zetterberg zetterlund zetterstrom zettle zettler zeug zeuner zezima zhan zhang zhao zheng zhou zhu ziarko zibell zic ziccardi zich zick zickefoose zickuhr zidek ziebarth ziebell ziegenbein ziegenfuss ziegenhorn zieger ziegler zieglmeier ziehl ziehm ziel zielinski zielke zielonka zieman ziemann ziemba ziemer zieminski ziemke zienkiewicz zier zierdt zierke zierlein zierman zierolf ziese zieske ziesman ziesmer zietlow zietz zigler zigman zigmund zike zikes zilber zilch zilk zilka zilke zill ziller zilliox zillman zillmer zillner zilz zimbelman zimmer zimmerer zimmerle zimmerli zimmerly zimmerman zimmermann zimmers zimmeth zimmie zimpel zimprich zinck zinda zindel zindell zinder zindt zine zingales zingaro zinger zingg zingler zink zinke zinkel zinker zinkgraf zinn zinner zinno zins zinser zinski zinsmaster zinsser zint zintel zinter zintz zinzer ziolkowski zion zipf ziplow zipp zippel zipprich zipser zirbel zirger zirk zirkel zirkle zirlott zischke zisk ziska ziske ziskin zisman zismer ziss zisumbo zitelli zitek zitka zitko zitlau zitman zitnik zito zittel zitter zitterkopf zitzke zitzman zitzmann ziv zivanovic zivkovic zivny zizzo zlatkin zlotnik zlotnick zmyslowski zobel zober zobrist zoch zock zody zoeckler zoeller zoellick zoellner zogg zohner zoladz zoldak zoller zollars zoller zollman zollner zolman zoltowski zombro zomchek zomermaand zompa zon zona zook zopfi zopp zoppi zorbas zorbaugh zorek zorger zorich zorilla zorn zornow zornes zoro zorro zorzi zoss zotz zoubek zoulek zuber zubieta zubik zubizarreta zubke zubler zubrod zuccaro zuccarello zuccarini zuccaro zucchi zucchini zuck zucker zuckerman zuckswert zuehlke zuehlsdorff zuercher zuern zufelt zug zuger zuhlke zuiderveen zuidema zuk zuker zukor zukowski zula zulauf zuleger zulich zulick zulkowski zullo zumalt zumba zumbo zumbrum zumbrun zumbrunnen zumdorf zumstein zumwalt zundel zunker zuniga zunno zupan zupancic zupke zupp zuppa zurawski zurbrigen zurbriggen zurcher zurek zurich zurita zurlinden zurlo zurn zurSchmiede zurweller zusman zust zutavern zutterman zutz zuver zuverink zwack zwahlen zwald zwan zwanziger zwarg zwart zwayer zweber zweifel zweig zweigle zwemer zwerling zwick zwicker zwickey zwickl zwieg zwiebel zwiefel zwiefelhofer zwieg zwiers zwilling zwingli zwirn zwirtz zwolanek zwolak zwolinski zyduck zygarlicke zygmunt zylka zylstra zymroz zysk zyskowski zytko zywicki zywot
  `);

  // ---------------- Medical / Clinical / Anatomy / Drug / Eponym Safe-Words (NEVER misidentify as people) ----------------
  const MEDICAL_SAFE_WORDS = buildSet(`
    patient patients pt pts client resident male female man woman boy girl gentleman lady infant neonate newborn child children
    hospital medical center clinic health healthcare unit ward floor room bed suite hall wing pavilion er ed icu ccu micu sicu cticu cvicu nicu picu pacu or ir cath lab labs
    doctor doctors dr physician physicians attending fellow resident intern hospitalist intensivist cardiologist nephrologist neurologist pulmonologist surgeon anesthetist anesthesiologist nurse nurses rn lpn cna np aprn crnp crna pa pac pharmacist pharmd social worker case manager therapist
    cardiology medicine internal family surgery orthopedics neurology psychiatry urology gastroenterology pulmonology nephrology endocrinology hematology oncology rheumatology dermatology pediatrics obstetrics gynecology geriatrics palliative hospice emergency critical care
    history past medical surgical meds medications allergies vitals exam physical assessment plan impression labs imaging echo tee tte ekg ecg cxr ct cta mri mra vq pet labs cr bun na k cl co2 hgb wbc plt inr ptt bnp probnp trop troponin tsh a1c ldl hdl ast alt bili alk
    takotsubo brugada marfan wenckebach mobitz babinski osler janeway rovsing virchow hashimoto kawasaki chagas lyme guillain barre fontan watchman impella mitraclip triclip corevalve sapien edwards medtronic abbott boston scientific st jude biotronik swan ganz foley timi chadsvasc chads vasc meld pugh killip sgarbossa wellens eisenmenger fallot dressler prinzmetal pancoast horner wernicke korsakoff lewy huntington tourette lou gehrig gehrigs reyes reye scheuermann legg calve perthes osgood schlatter dupuytren peyronie paget pagets meniere bellini boerhaave mallory weiss zenker zenkner meckel meckels mcburney murphys rovsings kehr kehrs cullen cullens koplik kernig brudzinski chvostek trousseau hoffman romberg dix hallpike epley barlow ortolani galeazzi lachman mcmurray drawer phalen tinel trendelenburg homans beck becks brodie leriche buerger wegener churg strauss goodpasture alport berger bergers igA henoch schonlein purpura toxic epidermal necrolysis wilson wilsons hemochromatosis gilbert gilberts dubin rotor crigler najjar budd chiari von willebrand bernard soulier glanzmann hegglin reed sternberg philadelphia bence jones kaposi epstein barr cytomegalovirus coxsackie norwalk rotavirus ebola marburg lassa zika dengue chikungunya insufficiency palsy esophagus cyst triad
    lasix furosemide bumex bumetanide torsemide demadex zaroxolyn metolazone hctz hydrochlorothiazide chlorthalidone spironolactone aldactone eplerenone inspra eliquis apixaban xarelto rivaroxaban pradaxa dabigatran savaysa edoxaban coumadin warfarin heparin lovenox enoxaparin fondaparinux argatroban bivalirudin angiomax plavix clopidogrel brilinta ticagrelor effient prasugrel aspirin asa entresto sacubitril valsartan lisinopril enalapril ramipril captopril losartan irbesartan candesartan olmesartan telmisartan hydralazine isordil isosorbide imdur nitroglycerin nitro metoprolol toprol lopressor carvedilol coreg bisoprolol propranolol atenolol labetalol esmolol nebivolol bystolic sotalol betapace amiodarone pacerone cordarone dronedarone multaq dofetilide tikosyn flecainide tambocor propafenone rythmol digoxin lanoxin lidocaine mexiletine verapamil diltiazem cardizem amlodipine norvasc nifedipine procardia nicardipine cardene clevidipine levophed norepinephrine epinephrine vasopressin phenylephrine neosynephrine dopamine dobutamine milrinone primacor atropine adenosine regadenoson lexiscan atorvastatin lipitor rosuvastatin crestor pravastatin simvastatin zocor ezetimibe zetia evolocumab repatha alirocumab praluent inclisiran leqvio bempedoic nexletol icosapent vascepa farxiga dapagliflozin jardiance empagliflozin invokana canagliflozin ozempic semaglutide wegovy mounjaro tirzepatide trulicity dulaglutide victoza liraglutide metformin glucophage glipizide glimepiride sitagliptin januvia insulin glargine lantus basaglar toujeo detemir levemir degludec tresiba lispro humalog aspart novolog regular nph humulin novolin vancomycin zosyn piperacillin tazobactam cefepime maxipime ceftriaxone rocephin cefazolin ancef cephalexin keflex meropenem merrem ertapenem invanz azithromycin zithromax doxycycline levofloxacin levaquin ciprofloxacin cipro metronidazole flagyl clindamycin linezolid zyvox daptomycin cubicin bactrim septra sulfamethoxazole trimethoprim fluconazole diflucan micafungin acyclovir valacyclovir valtrex oseltamivir tamiflu prednisone methylprednisolone solumedrol dexamethasone decadron hydrocortisone solu-cortef pantoprazole protonix omeprazole prilosec famotidine pepcid sucralfate carafate ondansetron zofran metoclopramide reglan loperamide imodium docusate colace senna miralax polyethylene glycol lactulose rifaximin xifaxan albuterol proair ventolin ipratropium atrovent duoneb budesonide symbicort fluticasone advair trelegy tiotropium spiriva montelukast singulair acetaminophen tylenol ibuprofen motrin advil naproxen aleve ketorolac toradol tramadol ultram oxycodone percocet hydrocodone norco morphine dilaudid hydromorphone fentanyl methadone gabapentin neurontin pregabalin lyrica duloxetine cymbalta sertraline zoloft escitalopram lexapro citalopram celexa fluoxetine prozac trazodone mirtazapine remeron haloperidol haldol quetiapine seroquel risperidone risperdal olanzapine zyprexa lorazepam ativan diazepam valium alprazolam xanax midazolam versed propofol diprivan dexmedetomidine precedex levothyroxine synthroid
    heart cardiac coronary myocardial ischemia infarct infarction stemi nstemi angina chest pain dyspnea orthopnea pnd edema anasarca ascites effusion pleural pericardial tamponade endocarditis myocarditis pericarditis cardiomyopathy hfref hfpef hfmref adhf chf shock cardiogenic septic hypovolemic obstructive hemorrhagic distributive afib atrial fibrillation flutter svt vt vfib vf pvc pac avb chb bradycardia tachycardia arrhythmia syncope presyncope dizziness vertigo stroke cva tia seizure encephalopathy delirium dementia depression anxiety psychosis copd asthma pneumonia pna aspiration pe dvt vte aki ckd esrd dialysis hd crrt hyperkalemia hypokalemia hyponatremia hypernatremia acidosis alkalosis anemia thrombocytopenia leukocytosis coagulopathy gi bleed gib ugib lgib hematemesis melena hematochezia pancreatitis cholecystitis cholangitis hepatitis cirrhosis ascites sbp uti pyelonephritis cellulitis osteomyelitis bacteremia sepsis sirs mods ards respiratory failure intubation tracheostomy peg ngt picc central line arterial line
    normal mild moderate severe trace trivial minimal small large massive acute chronic subacute stable unstable improved improving worsening resolved resolving persistent recurrent intermittent bilateral unilateral left right anterior posterior inferior lateral septal apical basal proximal mid distal ostial native graft lima rima svg lad lcx rca lm pda plv ef lvef rvef lv rv la ra ivc svc aorta aortic mitral tricuspid pulmonic stenosis regurgitation insufficiency prolapse sclerosis calcification vegetation thrombus embolus dissection aneurysm fistula pseudoaneurysm hematoma seroma
    today yesterday tomorrow morning afternoon evening night overnight daily twice weekly monthly hourly every prn bid tid qid qd qhs qam qpm iv po sq sc im sl pr inr ptt wbc rbc hgb hct plt bun cr gfr egfr ast alt alp tbil dbil alb tp ca mg phos gluc glu lact lac troponin trop ck ckmb bnp procalcitonin esr crp ferritin iron tibc tsh ft4 a1c lipid ldl hdl tg ua culture blood urine sputum stool wound cdiff mrsa vre esbl cre covid influenza rsv
    full code dnr dni comfort hospice palliative telemetry tele floor stepdown home rehab snf ltach osh transfer admit admission discharge signout handoff interval events overnight active problem problems pending results consult recommendations follow followup follow-up summary objective subjective review systemsros hpi pmh psh fh sh meds allergies labs imaging echo cath ekg vitals temp hr bp rr spo2 o2 weight bmi height
    january february march july september october november december jan feb mar apr jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday
    the and for with from into onto upon about after before during since until while when where which that this these those what who whom whose have has had been were was are will would could should shall might must can cannot
  `);

  // Eponym/surname words that may appear in BOTH real full patient names (e.g. "Rose Baker") AND medical eponyms ("Baker's cyst", "Addison's", "Wells score")
  const EPONYM_PROTECTED_SINGLES = buildSet(`
    parkinson parkinsons alzheimer alzheimers cushing addison graves hodgkin hodgkins crohn crohns raynaud raynauds sjogren sjogrens bell bells barrett barretts whipple ross baker bakers allen stevens johnson austin flint murphy turner wells ward hart may june april august grey brown white black green young norman
  `);

  const KNOWN_EPONYM_PHRASES = buildSet([
    'austin flint', 'stevens johnson', 'stevens-johnson', 'swan ganz', 'swan-ganz',
    'guillain barre', 'guillain-barre', 'lou gehrig', 'reed sternberg', 'reed-sternberg',
    'bence jones', 'epstein barr', 'epstein-barr', 'budd chiari', 'budd-chiari',
    'von willebrand', 'churg strauss', 'henoch schonlein', 'osgood schlatter',
    'mallory weiss', 'dubin johnson', 'crigler najjar', 'bernard soulier',
    'dix hallpike', 'legg calve perthes', 'grey turner'
  ].join(','));

  // Nouns right after a capitalized word that prove it's a medical eponym/device, NOT a person
  const EPONYM_FOLLOW_NOUNS = buildSet(`
    disease syndrome sign score criteria scale test reflex phenomenon effect triad tetrad murmur wave block rhythm pattern valve clip device catheter tube line drain graft procedure operation repair shunt fracture hernia cyst nodule body bodies cell cells index classification grade stage protocol trial study rule palsy esophagus cardiomyopathy dementia lymphoma nodes lesions tachycardia stenosis regurgitation complex pause interval axis defect malformation anomaly insufficiency artery vein nerve muscle tendon ligament bone joint space pouch loop canal duct node gland
  `);

  // Common English words (Title-Cased at start of sentences/bullets) that are NOT names
  const COMMON_NON_NAME_CAPS = buildSet(`
    The A An In On At By To For From With Without Over Under Through Into Upon About After Before During Since Until While When Where Why How What Which Who Whom Whose This That These Those Some Any All Each Every Both Few Many Most More Much Other Another Such Very Really Also Still Even Just Only Already Always Never Often Sometimes Usually Typically Generally Initially Currently Previously Recently Subsequently Finally However Therefore Although Though Because Unless Whereas Despite Besides Furthermore Moreover Meanwhile Otherwise Indeed Actually Essentially Basically Literally Approximately Nearly Almost About
    No Yes None Negative Positive Normal Abnormal Elevated Decreased Increased Stable Unstable Improving Worsening Resolved Persistent Acute Chronic Mild Moderate Severe Trace Small Medium Large Bilateral Unilateral Left Right Upper Lower Anterior Posterior Lateral Medial Proximal Distal Central Peripheral
    Admitted Discharged Transferred Presented Evaluated Consulted Followed Seen Examined Cleared Ordered Obtained Drawn Checked Reviewed Given Started Stopped Held Continued Discontinued Resumed Tapered Titrated Increased Decreased Switched Changed Added Removed Completed Scheduled Planned Recommended Pending Awaiting Discussed Updated Spoken Notified Contacted Accompanied Brought Lives Resides Works Reports Denies States Endorses Complains Tolerates Remains Appears Seems Looks Feels
    Hospital Medical Center Clinic Health Healthcare System Memorial General Regional University Community Veterans Assisted Living Nursing Home Skilled Rehab Rehabilitation Hospice Pavilion Institute Associates Cardiology Medicine Surgery Neurology Nephrology Pulmonology Urology Oncology Hematology Endocrinology Gastroenterology Rheumatology Dermatology Psychiatry Pediatrics Geriatrics Emergency Critical Care ICU CCU MICU SICU ED ER OR PACU Cath Echo EKG ECG Labs Plan Assessment Impression Summary Subjective Objective Interval Events Overnight Active Medications Meds Drips Vitals Exam Physical History Allergies Code Telemetry Status Room Bed Floor Ward Unit Case Signout Handoff
    Patient Patients Family Wife Husband Spouse Daughter Son Mother Mom Father Dad Sister Brother Niece Nephew Cousin Friend Neighbor Proxy Caregiver Team Primary Consulting Attending Fellow Resident Intern Nurse RN NP PA PCP
    Acct FIN CSN HAR MRN DOB SSN VIN NPI DEA DL Portal Phone Mobile Fax Email Address Residence
    Chief Complaint Present Illness Past Surgical Social Allergies Review Systems Diagnostics Imaging Procedures Microbiology Pathology Cultures Consults Recommendations Contingencies Disposition Discharge Instructions
    Heart Chest Lung Lungs Abdomen Neuro Extremities Skin Head Neck Eyes Ears Nose Throat Back Spine Pelvis Renal Liver Spleen Kidney Kidneys Bladder Bowel Stomach Colon Brain Spine Vessel Vessels Artery Vein Valve
    Lasix Eliquis Entresto Xarelto Plavix Brilinta Lovenox Coumadin Heparin Warfarin Aspirin Metoprolol Carvedilol Lisinopril Losartan Amlodipine Atorvastatin Rosuvastatin Insulin Metformin Vancomycin Zosyn Cefepime Ceftriaxone Azithromycin Prednisone Oxygen Nasal Cannula BiPAP CPAP Ventilator
    Full Code DNR DNI Comfort Measures Care Goals
  `);

  const US_STATES = buildSet(`
    AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR
  `);

  const US_CITIES = buildSet(`
    new york los angeles chicago houston phoenix philadelphia san antonio san diego dallas san jose austin jacksonville fort worth columbus charlotte san francisco indianapolis seattle denver washington boston el paso nashville detroit oklahoma city portland las vegas memphis louisville baltimore milwaukee albuquerque tucson fresno mesa sacramento atlanta kansas city colorado springs miami raleigh omaha long beach virginia beach oakland minneapolis tulsa arlington tampa new orleans wichita cleveland bakersfield aurora anaheim honolulu santa ana riverside corpus christi lexington stockton henderson saint paul st paul st louis saint louis cincinnati pittsburgh greensboro anchorage plano lincoln orlando irvine newark toledo durham chula vista fort wayne jersey city st petersburg saint petersburg laredo madison chandler buffalo lubbock scottsdale reno glendale gilbert winston-salem north las vegas norfolk chesapeake garland irving hialeah fremont boise richmond baton rouge spokane des moines tacoma san bernardino modesto fontana santa clarita birmingham oxnard fayetteville moreno valley rochester glendale yonkers huntington beach salt lake city grand rapids amarillo montgomery little rock akron augusta port st lucie grand prairie huntsville tallahassee overland park tempe knoxville providence broward coral gables aventura boca raton west palm beach fort lauderdale hollywood pembroke pines miramar doral kendall homestead naples sarasota bradenton clearwater gainesville ocala pensacola daytona beach melbourne lakeland winter haven palm bay delray beach boynton beach deerfield beach pompano beach plantation sunrise davie cooper city weston tamarac margate coconut creek parkland hallandale beach sunny isles north miami miami beach miami gardens miami lakes coral springs
    cambridge somerville brookline newton quincy worcester springfield providence hartford new haven stamford bridgeport albany syracuse rochester yonkers white plains new rochelle brooklyn queens bronx manhattan staten island long island hoboken paterson edison woodbridge trenton camden cherry hill bethesda rockville silver spring towson annapolis alexandria arlington reston fairfax norfolk charlottesville roanoke savannah macon marietta alpharetta roswell decatur greenville charleston columbia asheville wilmington durham chapel hill cary
    evanston skokie naperville schaumburg joliet rockford peoria madison green bay appleton ann arbor lansing kalamazoo dearborn troy southfield bloomington edina rochester duluth cedar rapids davenport sioux falls fargo bismarck
    plano frisco mckinney denton irving round rock sugar land the woodlands katy pasadena beaumont midland odessa lubbock metairie kenner lafayette shreveport biloxi gulfport tuscaloosa mobile
    scottsdale mesa chandler tempe gilbert peoria surprise boulder lakewood arvada thornton fort collins pueblo provo ogden orem sandy
    pasadena burbank santa monica beverly hills torrance inglewood downey compton pomona ontario rancho cucamonga corona palm springs santa barbara monterey palo alto mountain view sunnyvale santa clara cupertino fremont hayward berkeley walnut creek concord santa rosa bellevue redmond kirkland renton kent everett olympia vancouver beaverton gresham eugene salem bend
  `);

  const NAMED_FACILITY_ALIASES = [
    'Mount Sinai', 'Mt. Sinai', 'Mt Sinai', 'Mayo Clinic', 'Johns Hopkins', 'Mass General',
    'Massachusetts General', 'Cedars-Sinai', 'Cedars Sinai', 'Cleveland Clinic', 'Kaiser Permanente',
    'Baptist Health', 'South Miami Hospital', 'Jackson Memorial', 'Jackson South', 'Jackson North',
    'NYU Langone', 'MD Anderson', 'Mercy General', 'Mercy Hospital', 'Brigham and Women\'s',
    'NewYork-Presbyterian', 'New York Presbyterian', 'Presbyterian Hospital', 'Aventura Hospital',
    'Palmetto General', 'Kendall Regional', 'Larkin Community', 'HCA Florida', 'Memorial Regional',
    'Memorial Miramar', 'Memorial Pembroke', 'Memorial West', 'Holy Cross Health', 'Broward Health',
    'Cleveland Clinic Florida', 'Sylvester Comprehensive', 'Bascom Palmer', 'Nicklaus Children\'s',
    'Joe DiMaggio', 'Beth Israel', 'Lenox Hill', 'Northwell Health', 'Montefiore', 'Memorial Sloan Kettering',
    'Stanford Health', 'UCLA Medical', 'UCSF Medical', 'Barnes-Jewish', 'Geisinger', 'Intermountain Health',
    'AdventHealth', 'Ascension Sacred Heart', 'Tampa General', 'Sarasota Memorial', 'Lee Health',
    'Baylor St. Luke\'s', 'Houston Methodist', 'Texas Heart Institute', 'Rush University', 'Northwestern Memorial',
    'Emory University Hospital', 'Piedmont Atlanta', 'Grady Memorial', 'Vanderbilt University Medical',
    'Duke University Hospital', 'UNC Rex', 'Atrium Health', 'Novant Health', 'Sentara', 'Inova Fairfax',
    'Kindred Hospital', 'Encompass Health'
  ];

  // Words allowed inside a facility name bridge (prepositions/connectors)
  const FACILITY_SUFFIX_RE = '(?:Hospital|Medical\\s+Center|Med\\s+Center|Health\\s+System|Health\\s+Center|Healthcare\\s+Center|Healthcare|Regional\\s+Medical\\s+Center|Memorial\\s+Hospital|General\\s+Hospital|University\\s+Hospital|Children\'?s\\s+Hospital|Veterans\\s+Affairs(?:\\s+Medical\\s+Center)?|VA\\s+Medical\\s+Center|VAMC|Clinic|Outpatient\\s+Clinic|Urgent\\s+Care|Assisted\\s+Living(?:\\s+Facility)?|Memory\\s+Care|Nursing\\s+Home|Nursing\\s+Center|Nursing\\s+(?:and|&)\\s+Rehab(?:ilitation)?|Care\\s+Center|Skilled\\s+Nursing(?:\\s+Facility)?|Rehab(?:ilitation)?\\s+(?:Center|Hospital|Institute|Facility)|Hospice(?:\\s+Center|\\s+House)?|Health\\s+Pavilion|Cancer\\s+Center|Heart\\s+(?:Institute|Center|Hospital)|Cardiology\\s+(?:Associates|Group|Consultants|Center)|Medical\\s+(?:Associates|Group|Center)|Surgical\\s+Center|Senior\\s+Living|Retirement\\s+Community)';

  // Capitalized name token (supports O'Connor, Morales-Delgado, Jose, M.)
  const CAP_TOK = "(?:[A-Z\\u00C0-\\u00DE][a-zA-Z\\u00C0-\\u024F'’.-]{0,24})";
  const PARTICLES_SET = buildSet('de la del los las san santa st von van der den ter mac mc al bin ibn');

  const MONTH_MAP = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

  const NON_PERSON_DEPT_WORDS = buildSet(`
    cardiology nephrology neurology pulmonology gastroenterology hematology oncology endocrinology rheumatology dermatology psychiatry surgery orthopedics urology medicine internal family emergency critical care pharmacy nursing physical therapy occupational speech nutrition dietary social work case management palliative hospice hospitalist intensivist resident fellow attending intern team primary service consult consulting imaging radiology lab labs telemetry icu ccu micu sicu ed er or ems fire rescue paramedics police family patient wife husband daughter son mother father sister brother spouse partner proxy
  `);

  function isClinicalFractionContext(text, start, end) {
    const seg = text.slice(start, end);
    const before = text.slice(Math.max(0, start - 26), start);
    const after = text.slice(end, Math.min(text.length, end + 22));
    // Explicit clinical prefixes (BP 118/72, Entresto 49/51, 5/5 strength, 3/6 murmur, 4/10 pain)
    if (/(?:BP|SBP|DBP|MAP|Entresto|sacubitril|HCTZ|Norco|Percocet|Vicodin|Bactrim|Augmentin|Unasyn|Zosyn|Symbicort|Advair|Trelegy|Dulera|combivent|duoneb|vision|VA|acuity|strength|motor|power|murmur|grade|pain|score|scale|GCS|NIHSS|APGAR|TIMI|CHADS|NYHA|ratio|diluted|fraction|dil)\s*:?\s*$/i.test(before)) {
      return true;
    }
    if (/^\s*(?:%|mg|mcg|g\b|ml|mL|L\b|mmhg|tab|tabs|tablet|cap|puff|puffs|murmur|strength|motor|pain|vision|grade|score|scale|pts?\b|of\s+\d)/i.test(after)) {
      return true;
    }
    // Common clinical fraction values (when not preceded by a date keyword)
    const dateKwBefore = /\b(?:admitted|adm|dc|d\/c|discharged|on|since|from|date|dated|dob|born|ercp|cath|tte|echo|ekg|ecg|labs?|repeat|f\/u|followup|follow-up|visit|clinic|surgery|procedure|scheduled|started|held|stopped|presented|consult|seen|done|obtained|drawn|checked|reviewed|given|completed|ordered|planned|last|prior|tentative|goal)\s*:?\s*$/i.test(before);
    if (!dateKwBefore) {
      if (/^(?:[0-5]\/5|[1-6]\/6|[0-9]\/10|1\/2|1\/4|3\/4|24\/26|49\/51|97\/103|20\/20|20\/25|20\/30|20\/40|10\/10|12\/12)$/.test(seg)) {
        return true;
      }
      // Numbers like 118/72 have 118 > 12 so date regex already rejects them,
      // and small combos like 12/10 without date keyword and followed by / or unit
      if (/^\s*\/\s*\d/.test(after) || /\/\s*$/.test(before)) return true;
    }
    return false;
  }

  function validMonthDay(mo, dy) {
    const m = parseInt(mo, 10), d = parseInt(dy, 10);
    return m >= 1 && m <= 12 && d >= 1 && d <= 31;
  }

  function isReasonableNameToken(rawTok) {
    const clean = rawTok.replace(/^[.'’-]+|[.'’-]+$/g, '');
    if (!clean) return false;
    const f = fold(clean);
    if (!f || /^\d+$/.test(f)) return false;
    if (MEDICAL_SAFE_WORDS.has(f)) return false;
    if (COMMON_NON_NAME_CAPS.has(f)) return false;
    // Check hyphenated parts
    const subParts = f.split('-').filter(Boolean);
    if (subParts.length > 1) {
      if (subParts.some(sp => MEDICAL_SAFE_WORDS.has(sp))) return false;
    }
    return true;
  }

  function isFollowedByEponymNoun(text, endIdx) {
    const tail = text.slice(endIdx, endIdx + 48);
    // Allows optional "'s" or "s'" possessive before eponym noun
    const m = tail.match(/^\s*(?:['’]s|s['’])?\s+([A-Za-z-]{2,24})/);
    if (!m) return false;
    return EPONYM_FOLLOW_NOUNS.has(fold(m[1]));
  }

  function hasPersonContextBefore(text, startIdx) {
    const head = text.slice(Math.max(0, startIdx - 50), startIdx);
    return /\b(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Mx\.?|Sr\.?|Sra\.?|Dr\.?|Doctor|Professor|Prof\.?|Patient|Pt|Name|Wife|Husband|Spouse|Partner|Daughter|Son|Mother|Mom|Father|Dad|Sister|Brother|Niece|Nephew|Aunt|Uncle|Cousin|Granddaughter|Grandson|Caregiver|Proxy|HCP|POA|Guardian|Friend|Neighbor|NOK|Next\s+of\s+Kin|Emergency\s+Contact|Spoke\s+with|Discussed\s+with|Updated|Called|Notified|Contacted|Accompanied\s+by|Brought\s+in\s+by|Referred\s+by|Followed\s+by|Evaluated\s+by|Seen\s+by|Examined\s+by|Cleared\s+by|Attending|Fellow|Resident|Cardiologist|Hospitalist|PCP|RN|NP|PA-C|PA)\s*(?:is|:|,|-|\s)*$/i.test(head);
  }

  function hasSubjectVerbAfter(text, endIdx) {
    const tail = text.slice(endIdx, endIdx + 42);
    return /^\s+(?:is\s+a\s+\d+|was\s+(?:admitted|brought|transferred|found|seen|discharged|evaluated|started|taken|born)|presented|came\s+(?:in|to)|arrived|reports|denies|complains\s+of|states|endorses|lives\s+(?:in|with|at|alone)|resides|works\s+(?:as|at)|underwent|tolerated|remains)\b/i.test(tail);
  }


  // =====================================================================================
  // PASS 5: FAIL-CLOSED RESIDUAL SWEEP (lexicon-backed)
  // Every alphabetic token that survived passes 1-4 must PROVE it is safe: it has to be a
  // known English word, a known clinical/drug term, a short abbreviation, or on the user's
  // allow-list. Anything else (unknown words, name-lexicon words) is redacted. Words that are
  // BOTH a common English word and a name ("Rose", "Baker", "smith", "Will") are redacted
  // only when context says they are a name.
  // =====================================================================================
  let LEX = null;
  function setLexicon(src) {
    if (!src || !src.en || !src.med) { LEX = null; return false; }
    LEX = { en: buildSet(src.en), med: buildSet(src.med), enx: buildSet(src.enx || '') };
    return true;
  }
  function getLexicon() {
    if (LEX) return LEX;
    const g = (typeof globalThis !== 'undefined') ? globalThis : {};
    if (g.PhiLexicon) setLexicon(g.PhiLexicon);
    return LEX;
  }
  function isReady() {
    return !!getLexicon();
  }

  // Function words / auxiliaries that must never be read as a name even after a family cue
  // ("daughter will call", "son may visit", "wife is at bedside").
  const RESIDUAL_STOP = buildSet(`
    a an the and or but nor so yet if then than that this these those there here
    is are was were be been being am will would shall should can could may might must do does did done
    has have had having to too of in on at by for from with without into onto upon about over under
    not no yes he she they them him her his hers their theirs it its we us our you your i me my
    who whom whose what which when where why how also just still already again very
    called says said states stated reports reported wants wanted feels felt is at bedside
  `);

  // Cues after which a name-like (even dictionary) word is read as a person
  const RESIDUAL_PERSON_CUES = buildSet(`
    mr mrs ms miss mx dr doctor prof sr sra srta don dona
    wife husband spouse partner fiance fiancee daughter son mother mom father dad sister brother
    niece nephew aunt uncle cousin grandson granddaughter grandmother grandfather grandma grandpa
    stepson stepdaughter friend neighbor neighbour caregiver roommate boyfriend girlfriend guardian
    hija hijo esposo esposa madre padre hermana hermano nieta nieto sobrina sobrino tia tio abuela abuelo
    named called per rn lpn np pa attending fellow resident intern pcp hcp poa nok proxy
  `);
  const RESIDUAL_FAMILY_CUES = buildSet(`
    wife husband spouse partner fiance fiancee daughter son mother mom father dad sister brother
    niece nephew aunt uncle cousin grandson granddaughter grandmother grandfather grandma grandpa
    stepson stepdaughter friend neighbor neighbour caregiver roommate boyfriend girlfriend guardian
    hija hijo esposo esposa madre padre hermana hermano nieta nieto sobrina sobrino tia tio abuela abuelo
    named mr mrs ms miss dr sra sr pt patient rn np nurse nsg attending md pcp hermana hermano prima primo novia novio
  `);

  function lexHasWithStems(set, w) {
    if (!w) return false;
    if (set.has(w)) return true;
    const tries = [];
    const add = (suf, rep, min) => {
      if (w.length - suf.length >= (min || 3) && w.endsWith(suf)) tries.push(w.slice(0, w.length - suf.length) + rep);
    };
    add('ies', 'y'); add('es', ''); add('s', ''); add('ied', 'y'); add('ed', ''); add('ed', 'e');
    add('ing', ''); add('ing', 'e'); add('ly', ''); add('ily', 'y'); add('er', ''); add('ers', '');
    add('ation', 'e'); add('ations', 'e'); add('ization', 'ize');
    // doubled consonant: titrated/uptitrating are covered above; stopped -> stop
    ['ed', 'ing'].forEach(suf => {
      if (w.endsWith(suf) && w.length - suf.length >= 4) {
        const stem = w.slice(0, w.length - suf.length);
        if (stem[stem.length - 1] === stem[stem.length - 2]) tries.push(stem.slice(0, -1));
      }
    });
    for (let i = 0; i < tries.length; i++) if (set.has(tries[i])) return true;
    return false;
  }

  // Medical morphology: suffixes/prefixes that essentially never end/start a person's name
  const MED_SUFFIX_RE = /(?:itis|osis|oses|emia|emias|ectomy|ectomies|otomy|ostomy|plasty|scopy|scopic|algia|pathy|pathic|kinesis|kinetic|megaly|trophy|penia|cytosis|lysis|lytic|plegia|paresis|rrhea|rrhagia|uria|ectasis|ectasia|sclerosis|stenosis|spasm|genic|ology|ologist|ologic|ological|mab|tinib|zumab|ximab|pril|sartan|olol|statin|azole|cillin|mycin|micin|floxacin|cycline|dipine|parin|xaban|gatran|gliflozin|gliptin|glutide|tidine|prazole|setron|triptan|zepam|zolam|barbital|navir|ciclovir|cyclovir|vudine|thiazide|semide|ectomy|oscopy|ography|ogram|graphy|edema|emesis|esthesia|phagia|phasia|pnea|cardia|cardial|vascular|valvular|ventricular|atrial|renal|hepatic|pulmonary|thoracic|abdominal|cranial|spinal|femoral|basilar|axial|axilla|axillary|ferric|ferrous|maltose|carboxy)$/;
  const MED_PREFIX_RE = /^(?:cardio|hepato|nephro|neuro|pulmo|gastro|hemato|hemo|haemo|angio|arterio|veno|myo|osteo|arthro|derm|dermato|endo|peri|intra|inter|trans|sub|supra|infra|retro|para|post|pre|anti|non|de|re|un|bi|tri|hypo|hyper|dys|tachy|brady|poly|oligo|hemi|semi|micro|macro|multi|pan|pseudo|neo)(?=[a-z]{4,})/;
  function medMorphKnown(lex, w) {
    if (w.length >= 7 && MED_SUFFIX_RE.test(w)) return true;
    const pm = w.match(MED_PREFIX_RE);
    if (pm) {
      const rest = w.slice(pm[0].length);
      if (lex.med.has(rest) || lexHasWithStems(lex.med, rest) || lexHasWithStems(lex.en, rest)) return true;
    }
    return false;
  }

  function spanishClinicalVariants(w) {
    const v = new Set();
    if (w.length < 5) return [];
    const base = [w];
    if (/^hiper/.test(w)) base.push('hyper' + w.slice(5));
    if (/^hipo/.test(w)) base.push('hypo' + w.slice(4));
    if (/^neum/.test(w)) base.push('pneum' + w.slice(4));
    base.slice().forEach(b => { if (/f/.test(b)) base.push(b.replace(/f/g, 'ph')); if (/rr/.test(b)) base.push(b.replace(/rr/, 'rrh')); if (/ci/.test(b)) base.push(b.replace(/ci/g, 'cy')); });
    base.forEach(b => {
      v.add(b);
      if (/[ao]$/.test(b)) { v.add(b.slice(0, -1)); v.add(b.slice(0, -1) + 'e'); }
      if (/ion$/.test(b)) v.add(b.replace(/cion$/, 'tion').replace(/sion$/, 'sion'));
      if (/ico$|ica$/.test(b)) v.add(b.slice(0, -1));
      if (/osis$|itis$|emia$/.test(b)) v.add(b);
    });
    return [...v];
  }

  function isNameWord(w) {
    if (!w) return false;
    if (RESIDUAL_PERSON_CUES.has(w) || NON_PERSON_DEPT_WORDS.has(w) || (typeof NEVER_NAME !== 'undefined' && NEVER_NAME.has(w))) return false;
    if (FIRST_NAMES.has(w) || LAST_NAMES.has(w) || AMBIGUOUS_FIRST_NAMES.has(w)) return true;
    const noApos = w.replace(/['’]/g, '');
    if (noApos !== w && (FIRST_NAMES.has(noApos) || LAST_NAMES.has(noApos))) return true;
    return false;
  }

  function residualSweep(text, spans, opts) {
    const lex = getLexicon();
    if (!lex) {
      const err = new Error('PHI lexicon not loaded — refusing to scrub (fail-closed)');
      err.code = 'PHI_LEXICON_MISSING';
      throw err;
    }
    const allow = opts.allowSet || new Set();
    const out = [];
    const n = text.length;
    // mask: 0 = free, 1 = covered by an earlier span or placeholder
    const mask = new Uint8Array(n + 1);
    const nameSpanAt = new Uint8Array(n + 1); // 1 where an earlier PERSON-ish span sits
    const placeSpanAt = new Uint8Array(n + 1); // 1 where an earlier LOCATION/ADDRESS/FACILITY span sits
    spans.forEach(sp => {
      for (let i = sp.start; i < sp.end; i++) mask[i] = 1;
      if (/^(?:PATIENT|PERSON|CLINICIAN|CUSTOM|NAME)$/.test(sp.type)) {
        for (let i = sp.start; i < sp.end; i++) nameSpanAt[i] = 1;
      }
      if (/^(?:LOCATION|ADDRESS|FACILITY)$/.test(sp.type)) {
        for (let i = sp.start; i < sp.end; i++) placeSpanAt[i] = 1;
      }
    });
    let pm;
    const rePlace = /\[\[[A-Z0-9_]+\]\]|\[[A-Z0-9_+]+\]/g;
    while ((pm = rePlace.exec(text)) !== null) {
      for (let i = pm.index; i < pm.index + pm[0].length; i++) mask[i] = 1;
    }
    const isFree = (s, e) => { for (let i = s; i < e; i++) if (mask[i]) return false; return true; };

    // ---- 5A. Alphanumeric identifiers: plates, member IDs, MBIs, serials, unlabeled long numbers
    const reAlnumId = /(?<![A-Za-z0-9])[A-Za-z0-9]+(?:[-][A-Za-z0-9]+)*(?![A-Za-z0-9])/g;
    while ((pm = reAlnumId.exec(text)) !== null) {
      const tok = pm[0];
      const s = pm.index, e = s + tok.length;
      if (!isFree(s, e)) continue;
      const digits = (tok.match(/\d/g) || []).length;
      const letters = (tok.match(/[A-Za-z]/g) || []).length;
      const upper = (tok.match(/[A-Z]/g) || []).length;
      const lower = letters - upper;
      let isId = false;
      if (/^\d+(?:[.,]\d+)?(?:-\d+(?:[.,]\d+)?)?[a-z]{1,5}$/.test(tok)) {
        // "48-72h", "1000mg", "2-3wk": quantities with unit suffix, never identifiers
      } else if (letters === 0 && digits >= 7 && /(?:\((?:H|L|HH|LL)\)|mmol\/L|mg\/dL|g\/dL|pg\/mL|ng\/L|ng\/mL|mL\/min|\/[µu]L|mEq\/L|U\/L|%)\s*$/.test(text.slice(Math.max(0, s - 8), s))) {
        // "134 (L)136137138139", "mmol/L4.13.8..." : values glued in a pasted lab table, keep
      } else if (letters === 0 && digits >= 7) {
        // pure number runs (with optional dashes) of 7+ digits: phone/MRN/acct fragments
        isId = true;
      } else if (letters > 0 && digits >= 3 && tok.length >= 6 && lower <= 1) {
        // ABC1234, W123456789, 1EG4-TE5-MK73, SN# XK29384
        // keep clinical alphanumerics: CHA2DS2, HbA1c (lowercase present), T2DM, 412-B
        isId = digits >= 4 || (letters >= 2 && /\d[A-Za-z]|[A-Za-z]\d/.test(tok) && tok.replace(/-/g, '').length >= 7);
      }
      if (isId && /\b(?:[Rr]oom|ROOM|[Rr]m|RM|[Bb]ed|BED|[Uu]nit|[Ff]loor|[Ss]uite|[Bb]ay|[Pp]od)\.?[ \t#:]*$/.test(text.slice(Math.max(0, s - 10), s)) && digits <= 5 && tok.length <= 8) isId = false;
      if (isId) {
        out.push({ start: s, end: e, type: 'MRN', priority: 70, reason: 'residual-alnum-id', text: tok, entityKey: 'MRN:' + tok.toUpperCase() });
        for (let i = s; i < e; i++) mask[i] = 1;
      }
    }
    // ---- 5B. ZIP after a state abbreviation without comma ("Miami FL 33125")
    const reStZip = /\b([A-Z]{2})[ \t]+(\d{5}(?:-\d{4})?)\b/g;
    while ((pm = reStZip.exec(text)) !== null) {
      if (!US_STATES.has(fold(pm[1]))) continue;
      const s = pm.index + pm[0].lastIndexOf(pm[2]), e = s + pm[2].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'ADDRESS', priority: 70, reason: 'residual-state-zip', text: pm[2], entityKey: 'ADDRESS:' + pm[2] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }

    // ---- 5B2. Short labeled numbers: pagers, extensions, callbacks ("pager 2281", "x4521", "Pager A 1177")
    const reShortNum = /\b(?:pager|pgr|beeper|ext\.?|extension|vocera|spectra|cb|call[ \t]*back|x)[ \t]*[:#]*[ \t]*[:#]*[ \t]*(?:[A-Za-z][ \t]+)?(\d{3,6})(?!\d)/gi;
    while ((pm = reShortNum.exec(text)) !== null) {
      const s = pm.index + pm[0].lastIndexOf(pm[1]), e = s + pm[1].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'PHONE', priority: 70, reason: 'residual-pager-ext', text: pm[1], entityKey: 'PHONE:' + pm[1] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    // ---- 5B2b. Space-separated phones ("813 555 0172") and labeled staff/interpreter/badge IDs
    const reSpacedPhone = /(?<![\d-])(?:\+?1[ \t]+)?\(?\d{3}\)?[ \t]+\d{3}[ \t]+\d{4}(?![\d-])/g;
    while ((pm = reSpacedPhone.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'PHONE', priority: 70, reason: 'residual-spaced-phone', text: pm[0], entityKey: 'PHONE:' + pm[0].replace(/\D/g, '') });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    const reLabeledNum = /\b(?:interpreter|ID|badge|employee|staff|operator|paged|page|beeped|room\s+phone|vocera)[ \t]*(?:ID|#|no\.?|number)?[ \t]*(?:used|is|was)?[ \t]*[:#]*[ \t]*(\d{3,8})(?!\d)/gi;
    while ((pm = reLabeledNum.exec(text)) !== null) {
      const s = pm.index + pm[0].lastIndexOf(pm[1]), e = s + pm[1].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'MRN', priority: 70, reason: 'residual-labeled-number', text: pm[1], entityKey: 'MRN:' + pm[1] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    // Ages 90+ in remaining forms: "90 y.o.", "91 yrs", and "Name, 91," right after a name
    const reAge90b = /\b(9\d|1[01]\d)(?=[ \t]*(?:y\.[ \t]?o\.?|y\/o|yo\b|yrs?\b|years?\b|a[ñn]os\b|yF\b|yM\b))/gi;
    while ((pm = reAge90b.exec(text)) !== null) {
      const s = pm.index, e = s + pm[1].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'AGE', priority: 70, reason: 'residual-age90', text: pm[1], entityKey: 'AGE:' + pm[1] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    const reAgedNum = /\b(?:aged?|edad(?:[ \t]+de)?)[ \t:]*(9\d|1[01]\d)\b/gi;
    while ((pm = reAgedNum.exec(text)) !== null) {
      const s = pm.index + pm[0].lastIndexOf(pm[1]), e = s + pm[1].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'AGE', priority: 70, reason: 'residual-aged-90', text: pm[1], entityKey: 'AGE:' + pm[1] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    const reAgeAfterName = /,[ \t]*(9\d|1[01]\d)(?=[ \t]*(?:,|\)|$|[ \t]+(?:y|yo|M|F|male|female|man|woman|w|with)\b))/gm;
    while ((pm = reAgeAfterName.exec(text)) !== null) {
      if (pm.index < 1 || !nameSpanAt[pm.index - 1]) continue;
      const s = pm.index + pm[0].lastIndexOf(pm[1]), e = s + pm[1].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'AGE', priority: 70, reason: 'residual-age90-after-name', text: pm[1], entityKey: 'AGE:' + pm[1] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }

    // ---- 5B2c. Dotted initials ("O.V.", "J. R.") — names unless a known dotted abbreviation
    const reDotInit = /(?<![A-Za-z.])([A-Z])\.[ \t]?([A-Z])\.(?:[ \t]?([A-Z])\.)?(?![A-Za-z])/g;
    const DOTTED_OK = /^(?:US|UK|AM|PM|MD|DO|NP|PA|RN|OD|OS|OU|PO|IV|IM|DC|NG|ER|ED|OR|BID|TID|QID|QD|QOD|QHS|PRN|NPO|ICU|DNR|DNI|AKA|BKA|EKG|ECG|LV|RV|GI|GU|UA|UTI|CT|VS|ID|IR|ENT|OB|PT|OT|SW|CM|VA|BP|HR|RR|LA|RA|DOB|DOA|ETA|RSVP|USA|NYC|LLC|INC|PC)$/;
    while ((pm = reDotInit.exec(text)) !== null) {
      const letters = (pm[1] || '') + (pm[2] || '') + (pm[3] || '');
      if (DOTTED_OK.test(letters)) continue;
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'NAME', priority: 70, reason: 'residual-dotted-initials', text: pm[0], entityKey: 'NAME:' + letters });
      for (let i = s; i < e; i++) { mask[i] = 1; nameSpanAt[i] = 1; }
    }

    // ---- 5B2d. Streets without a house number ("on 5th ave", "e 7th st", "Atlantic Ave", "sw 8th st")
    const reStreetNoNum = /\b(?:(?:[NSEW]|NE|NW|SE|SW|ne|nw|se|sw|north|south|east|west|North|South|East|West)[ \t]+)?(?:\d{1,3}(?:st|nd|rd|th)|[A-Z][a-z]{2,}(?:[ \t]+[A-Z][a-z]{2,})?)[ \t]+(?:[Ss]t(?:reet)?|[Aa]ve(?:nue)?|[Rr]d|[Rr]oad|[Bb]lvd|[Bb]oulevard|[Dd]r(?:ive)?|[Ll]n|[Ll]ane|[Cc]t|[Cc]ourt|[Pp]kwy|[Pp]arkway|[Hh]wy|[Hh]ighway|[Tt]er(?:race)?|[Cc]ir(?:cle)?|[Pp]l(?:ace)?|[Ww]ay|[Tt]rl|[Tt]rail)\b\.?/g;
    while ((pm = reStreetNoNum.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      const words = pm[0].split(/[ \t]+/);
      // "Dr Smith"/"St Mary" style titles are handled elsewhere; require ordinal or a capitalized non-clinical street word
      if (!/\d/.test(pm[0])) {
        const w0 = fold(words[words.length - 2] || '');
        if (MEDICAL_SAFE_WORDS.has(w0) || COMMON_NON_NAME_CAPS.has(w0) || lex.med.has(w0)) continue;
        if (/^(?:Dr|St|Ct|Pl)\.?$/i.test(words[words.length - 1]) && !/(?:^|\b)(?:on|at|off|from|near|to)[ \t]+$/i.test(text.slice(Math.max(0, s - 6), s))) continue;
      }
      out.push({ start: s, end: e, type: 'ADDRESS', priority: 70, reason: 'residual-street-nonum', text: pm[0], entityKey: 'ADDRESS:' + fold(pm[0]) });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    // Spanish written dates ("3 de mayo 2026", "el 14 de diciembre")
    const reEsDate = /\b\d{1,2}[ \t]+de[ \t]+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:[ \t]+(?:de[ \t]+|del[ \t]+)?(?:19|20)\d{2})?\b/gi;
    while ((pm = reEsDate.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'DATE', priority: 70, reason: 'residual-es-date', text: pm[0], entityKey: 'DATE:' + fold(pm[0]) });
      for (let i = s; i < e; i++) mask[i] = 1;
    }
    // Store numbers of pharmacy/retail chains ("CVS 2219", "Walgreens #4471") and the chain name itself
    const reChain = /\b(?:CVS|cvs|Walgreens|walgreens|Rite[ \t]+Aid|rite[ \t]+aid|Publix|publix|Walmart|walmart|Winn[ -]Dixie|winn[ -]dixie|Costco|costco|Kroger|kroger|Lowe['’]?s|lowe['’]?s|lowes|Home[ \t]+Depot|home[ \t]+depot|Navarro|navarro|Sedano['’]?s|sedanos)(?:[ \t]*(?:Pharmacy|pharmacy|store|Store))?(?:[ \t]*#?[ \t]*\d{2,6})?\b/g;
    while ((pm = reChain.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'FACILITY', priority: 70, reason: 'residual-retail-chain', text: pm[0], entityKey: 'FACILITY:' + fold(pm[0]) });
      for (let i = s; i < e; i++) mask[i] = 1;
    }

    // Spelled-out ages 90+ ("ninety-two year old", "age ninety", "one hundred years old")
    const reAgeWords = /\b(ninety(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one[ \t]+hundred(?:[ \t]+(?:and[ \t]+)?(?:one|two|three|four|five|six|seven|eight|nine|ten))?|(?:noventa|cien)(?:[ \t]+y[ \t]+\w+)?)(?=[ \t-]*(?:years?|yrs?|yo|y\/o|a[ñn]os)\b)|\b(?:age[d]?|edad)[ \t:]+(ninety(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one[ \t]+hundred)\b/gi;
    while ((pm = reAgeWords.exec(text)) !== null) {
      const val = pm[1] || pm[2];
      const s = pm.index + pm[0].lastIndexOf(val), e = s + val.length;
      if (!isFree(s, e)) continue;
      out.push({ start: s, end: e, type: 'AGE', priority: 70, reason: 'residual-age90-words', text: val, entityKey: 'AGE:' + fold(val) });
      for (let i = s; i < e; i++) mask[i] = 1;
    }

    // ---- 5B3. Bare month/day ("11/30", "12/05"): a date unless it is clearly a clinical ratio (5/5, 3/6, BP, Entresto 49/51)
    const reMD = /(?<![\d\/.])(\d{1,2})\/(\d{1,2})(?![\d\/])/g;
    while ((pm = reMD.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      if (!validMonthDay(pm[1], pm[2])) continue;
      const prevW = (text.slice(Math.max(0, s - 24), s).match(/([A-Za-z\/]+)[ \t:]*$/) || [])[1] || '';
      const nextW = (text.slice(e, e + 24).match(/^[ \t]*([A-Za-z]+)/) || [])[1] || '';
      const dateCue = /^(?:on|seen|since|from|admitted|adm|dc|d\/c|discharged|f\/u|fu|scheduled|until|by|last|next|due|through|thru|starting|started|dated|date|visit|appt|appointment|surgery|procedure|cath|echo|tte|tee|ct|mri|cxr|labs?|el|del|desde|hasta|dob|born|died|expired|before|after|of)$/i;
      if (!dateCue.test(prevW)) {
        const RATIO_WORDS = /^(?:pulses?|dtrs?|reflexes|bcx|bcxs|cultures?|bottles?|sets?|criteria|sirs|qsofa|meets|met|lobes?|vessels?|views?|strength|grip|motor|power|beats?|positive|negative|pos|neg|bilaterally|bilateral|symmetric|symmetrical|throughout|scale|score)$/i;
        // only words that take a count ratio ("pulses 2/4", "2/2 bottles", "2/3 criteria"); general clinical words
        // before a date ("s/p chole 11/30", "ER 12/05") must NOT turn a date into a ratio
        const clin = (w) => !!w && RATIO_WORDS.test(w);
        if (clin(prevW) || clin(nextW)) continue;
      }
      if (!dateCue.test(prevW) && isClinicalFractionContext(text, s, e)) continue;
      out.push({ start: s, end: e, type: 'DATE', priority: 70, reason: 'residual-month-day', text: pm[0], entityKey: 'DATE:' + pm[0] });
      for (let i = s; i < e; i++) mask[i] = 1;
    }

    // ---- 5C. Word tokens
    const reTok = /[A-Za-zÀ-ɏḀ-ỿ]+(?:['’][A-Za-zÀ-ɏḀ-ỿ]+)*/g;
    const toks = [];
    while ((pm = reTok.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      toks.push({ s, e, raw: pm[0], free: isFree(s, e), cls: 'keep', why: '' });
    }

    const sentenceStartAt = (s) => {
      const before = text.slice(Math.max(0, s - 4), s);
      return s === 0 || /(?:^|[\r\n]|[.!?:;•|*>\-][ \t]*|\(\s*)$/.test(before) || /[\r\n][ \t]*$/.test(text.slice(Math.max(0, s - 12), s));
    };

    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (!t.free) continue;
      const raw = t.raw;
      const wAp = fold(raw);
      const base = wAp.replace(/['’]s$/, '');
      const plain = base.replace(/['’]/g, '');
      if (allow.has(wAp) || allow.has(base) || allow.has(plain)) continue;
      const letters = plain.replace(/[^a-z]/g, '').length;
      if (letters <= 1) continue; // single letters / initials handled in 5D
      const isAllCaps = raw === raw.toUpperCase() && /[A-Z]/.test(raw);
      const isCap = /^[A-ZÀ-Þ]/.test(raw);
      const nameHit = (isNameWord(base) || isNameWord(plain)) && !(/^days?$/.test(plain) && /^\s*\d/.test(text.slice(t.e, t.e + 4)));
      let med = lexHasWithStems(lex.med, plain) || MEDICAL_SAFE_WORDS.has(plain) || EPONYM_PROTECTED_SINGLES.has(plain) || EPONYM_FOLLOW_NOUNS.has(plain);
      if (!med && !nameHit && plain.length >= 5) med = spanishClinicalVariants(plain).some(x => lex.med.has(x) || lexHasWithStems(lex.med, x));
      if (!med && !nameHit && plain.length >= 6 && medMorphKnown(lex, plain) && !(isCap && lex.enx.has(plain))) {
        // capitalized prefix+word compounds ("Overbeck") are only trusted when the remainder is clinical
        const pmx = plain.match(MED_PREFIX_RE);
        med = !isCap || MED_SUFFIX_RE.test(plain) || (pmx && (lex.med.has(plain.slice(pmx[0].length)) || lexHasWithStems(lex.med, plain.slice(pmx[0].length))));
      }
      const en = lexHasWithStems(lex.en, plain) || COMMON_NON_NAME_CAPS.has(plain);
      const known = med || en;
      t.known = known;
      t.med = med;
      t.epo = EPONYM_PROTECTED_SINGLES.has(plain);

      if (isAllCaps && plain.length <= 3 && !med) {
        const prevT = toks[i - 1];
        if (prevT && /^(?:pt|patient|mr|mrs|ms|miss|mx|dr|rn|np|pa)\.?$/i.test(prevT.raw) && /^\.?[ \t:]{1,3}$/.test(text.slice(prevT.e, t.s))) {
          t.cls = 'name'; t.why = 'residual-initials'; continue;
        }
      }
      if (isAllCaps && !nameHit) {
        if (known) continue;
        // Unknown ALL-CAPS: short tokens are abbreviations (HFrEF, TAVR, CABG); longer ones must be known
        if (plain.length <= 4) continue;
        if (plain.length <= 7 && !/[aeiouy]/.test(plain)) continue;
        t.cls = 'unknown'; t.why = 'residual-unknown-caps';
        continue;
      }
      // Mixed-case abbreviations like HFrEF, BiPAP, NTproBNP: keep if they look like abbreviations, not names
      if (!isAllCaps && /[A-Z]/.test(raw.slice(1)) && !/['’]/.test(raw) && !/^(?:Mc|Mac|De|Di|La|Le|Van|Von|O)[A-Z]/.test(raw) && !nameHit) {
        if (known || plain.length <= 6) continue;
      }
      if (med && !nameHit) continue;
      if (nameHit && !known) { t.cls = 'name'; t.why = 'residual-name-lexicon'; continue; }
      if (isCap && plain.length >= 4 && !med && !nameHit && lex.enx.has(plain) && !RESIDUAL_STOP.has(plain) && !COMMON_NON_NAME_CAPS.has(plain) && !(sentenceStartAt(t.s) && plain.length <= 4)) {
        // Frequent modern words missing from the core dictionary are mostly proper nouns when capitalized
        // (Johannesburg, Toronto, Facebook): fail closed.
        t.cls = 'unknown'; t.why = 'residual-proper-noun'; continue;
      }
      if (nameHit && known) { t.cls = 'overlap'; continue; }
      if (known) continue;
      // Unknown word (not English, not clinical, not a known name)
      if (!isCap && plain.length <= 3) continue;   // lowercase shorthand: hx, abx, sx, c/o pieces
      if (isCap && plain.length <= 2) continue;
      t.cls = 'unknown'; t.why = 'residual-unknown-word';
    }

    // Context resolution for overlap tokens (dictionary words that are also names) and initials
    const gapIsJoin = (a, b) => /^[ \t]*(?:[-–][ \t]*|,[ \t]+|[ \t]+)?$/.test(text.slice(a.e, b.s)) && text.slice(a.e, b.s).length <= 3 && !/[\r\n]/.test(text.slice(a.e, b.s));
    const isRedactedTok = (t) => !t.free ? (nameSpanAt[t.s] === 1) : (t.cls === 'name' || t.cls === 'unknown' || t.cls === 'ctxname');
    const isNameTok = (t) => !t.free ? (nameSpanAt[t.s] === 1) : (t.cls === 'name' || t.cls === 'ctxname');
    const prevWord = (i) => (i > 0 ? toks[i - 1] : null);
    const cueBefore = (i) => {
      // up to two words back: "his wife Rose", "spoke w/ daughter maria", "per Dr. White"
      for (let k = 1; k <= 2; k++) {
        const p = toks[i - k];
        if (!p) return null;
        const gap = text.slice(p.e, (toks[i - k + 1] || toks[i]).s);
        if (/[\r\n]/.test(gap) || gap.length > 4) return null;
        const pf = fold(p.raw).replace(/['’]s$/, '');
        if (RESIDUAL_PERSON_CUES.has(pf)) return pf;
        if (k === 1 && !/^(?:his|her|their|the|w|our)$/.test(pf)) return null;
      }
      return null;
    };
    let changed = true, guard = 0;
    while (changed && guard++ < 6) {
      changed = false;
      for (let i = 0; i < toks.length; i++) {
        const t = toks[i];
        if (!t.free || t.cls !== 'overlap') continue;
        const f = fold(t.raw).replace(/['’]s$/, '');
        const isCap = /^[A-ZÀ-Þ]/.test(t.raw);
        const prev = toks[i - 1], next = toks[i + 1];
        let hit = '';
        const adjOk = (o) => isCap ? isRedactedTok(o) : (isNameTok(o) && !RESIDUAL_STOP.has(f));
        if (prev && gapIsJoin(prev, t) && adjOk(prev)) hit = 'residual-adjacent-name';
        else if (next && gapIsJoin(t, next) && adjOk(next)) hit = 'residual-adjacent-name';
        if (!hit && isCap && !t.med && !t.epo && !sentenceStartAt(t.s) && !AMBIGUOUS_FIRST_NAMES.has(f) && prev && gapIsJoin(prev, t) && /^(?:for|with|w|covering|cc|paged|texted|messaged|emailed|thanks|thank)$/i.test(prev.raw)) hit = 'residual-weak-cue-name';
        if (!hit) {
          const cue = cueBefore(i);
          if (cue && (isCap ? true : (RESIDUAL_FAMILY_CUES.has(cue) && !RESIDUAL_STOP.has(f)))) hit = 'residual-cue-name';
        }
        if (!hit && isCap && !sentenceStartAt(t.s) && next && gapIsJoin(t, next) && next.free && next.cls === 'overlap' && /^[A-Z]/.test(next.raw)) {
          // "Rose Baker" mid-sentence: two capitalized name-lexicon words in a row
          const nf = fold(next.raw).replace(/['’]s$/, '');
          if ((FIRST_NAMES.has(f) || AMBIGUOUS_FIRST_NAMES.has(f)) && LAST_NAMES.has(nf) && !isFollowedByEponymNoun(text, next.e)) hit = 'residual-cap-pair';
        }
        if (!hit && isCap) {
          const rawNoPoss = t.raw.replace(/['’]s$/i, '');
          const afterTok = text.slice(t.e, t.e + 60);
          if (/['’]s$/i.test(t.raw) && !isFollowedByEponymNoun(text, t.s + rawNoPoss.length) && (!t.epo || /^[ \t]+(?:wife|husband|spouse|partner|son|daughter|mother|mom|father|dad|sister|brother|family|kids|children|grandson|granddaughter|caregiver|friend|number|phone|cell|mobile|pager|clinic|office|house|home|apartment|address|email|car|insurance|pcp|doctor|nurse|boss|work|job|employer)\b/i.test(afterTok))) hit = 'residual-possessive-name';
          else if (/^[ \t]*(?:\(|,)[ \t]*(?:night[ \t]+|day[ \t]+|charge[ \t]+|primary[ \t]+|bedside[ \t]+)?(?:RN|LPN|NP|PA|CNA|MD|DO|PT|OT|SLP|RT|SW|CM|case[ \t]+m|nurse|attending|resident|fellow|intern|son|daughter|wife|husband|sister|brother|mother|father|friend|neighbou?r|hija|hijo|esposa|esposo|hermana|hermano|madre|padre|mama|papa|nieta|nieto|sobrina|sobrino|tia|tio|abuela|abuelo|prima|primo|vecina|vecino|amiga|amigo)\b/i.test(afterTok)) hit = 'residual-role-name';
          else if (/^[ \t]+(?:says|said|states|stated|reports|reported|agrees|agreed|wants|wanted|asked|asks|called|calls|confirms|confirmed|declines|declined|refuses|refused|feels|felt|thinks|prefers|requests|requested|understands|notes|noted|has|will[ \t]+(?:call|visit|come|bring|cover|follow)|is[ \t]+(?:aware|here|at[ \t]+(?:the[ \t]+)?bedside|the[ \t]+(?:HCP|POA|proxy|NOK|contact)))\b/.test(afterTok)) hit = 'residual-speaker-name';
          else if (/^[ \t]+family\b/i.test(afterTok)) hit = 'residual-family-name';
          else if (!t.med && !t.epo && !AMBIGUOUS_FIRST_NAMES.has(f) && (FIRST_NAMES.has(f) || LAST_NAMES.has(f)) && /^[ \t]+(?:was|is|remains|appears|appeared|seems|denies|denied|endorses|complains|tolerating|tolerated|covering|covers|slept|ate|walked|ambulated|presented|presents|underwent|received|returned|returns|arrived|signed|paged|texted)\b/.test(afterTok)) hit = 'residual-subject-name';
          else if (/^[ \t]*,?[ \t]+\d{1,3}[ \t]*(?:[MF]|yo|y\/o|yM|yF)\b/.test(afterTok) && !t.med) hit = 'residual-agesex-name';
          else if (/\([ \t]*$/.test(text.slice(Math.max(0, t.s - 3), t.s)) && /^[ \t]*\)/.test(afterTok)) {
            // nickname in parentheses right after a name: "Alejandro Ruiz (Ale)"
            const pIdx = text.lastIndexOf('(', t.s) - 1;
            let q = pIdx; while (q >= 0 && /[ \t]/.test(text[q])) q--;
            if (q >= 0 && nameSpanAt[q] && !t.med && !NON_PERSON_DEPT_WORDS.has(f) && !NEVER_NAME.has(f)) hit = 'residual-nickname';
          }
          if (!hit) {
            const beforeTok = text.slice(Math.max(0, t.s - 24), t.s);
            if (!t.med && /\b(?:lives?|living|resides?|residing|moved|visiting|born|relocated|vive|reside)[ \t]+(?:in|from|near|en|at)[ \t]+$|\bfrom[ \t]+$/i.test(beforeTok)) hit = 'residual-location-cue';
          }
        }
        if (hit && (t.med || t.epo) && isFollowedByEponymNoun(text, t.s + t.raw.replace(/['’]s$/i, '').length)) hit = '';
        if (hit) { t.cls = 'ctxname'; t.why = hit; changed = true; if (next && next.free && next.cls === 'overlap' && hit === 'residual-cap-pair') { next.cls = 'ctxname'; next.why = hit; } }
      }
    }
    // ---- 5C1b. Strong patterns that override dictionary words (Titlecase only)
    const tokAt = new Map(); toks.forEach((t, i) => tokAt.set(t.s, i));
    const markTok = (s, why) => { const i = tokAt.get(s); if (i === undefined) return; const t = toks[i]; if (t.free && (t.cls === 'keep' || t.cls === 'overlap')) { t.cls = 'ctxname'; t.why = why; } };
    // "Gerber, Ana 49F" / "Lane, Joy M 71F" sign-out rows
    const reLastFirstAge = /\b([A-Z][a-z\u00C0-\u024F'’-]+),[ \t]+([A-Z][a-z\u00C0-\u024F'’-]+)(?:[ \t]+([A-Z])\.?)?[ \t]+\d{1,3}[ \t]*(?:[MF]|yo|y\/o)\b/g;
    while ((pm = reLastFirstAge.exec(text)) !== null) {
      const f1 = fold(pm[1]), f2 = fold(pm[2]);
      if ((MEDICAL_SAFE_WORDS.has(f1) || COMMON_NON_NAME_CAPS.has(f1)) && !isNameWord(f1)) continue;
      if (lex.med.has(f1) && lex.med.has(f2) && !isNameWord(f1) && !isNameWord(f2)) continue;
      markTok(pm.index, 'residual-last-first-age');
      markTok(pm.index + pm[0].indexOf(pm[2], pm[1].length), 'residual-last-first-age');
    }
    toks.forEach((t, i) => {
      if (!t.free || !(t.cls === 'keep' || t.cls === 'overlap') || !t.known || !/^[A-Z][a-z\u00C0-\u024F'’]+$/.test(t.raw)) return;
      const afterTok = text.slice(t.e, t.e + 30);
      const beforeTok = text.slice(Math.max(0, t.s - 24), t.s);
      if (/^[ \t]*,?[ \t]+\d{1,3}[ \t]*(?:[MF]|yo|y\/o|yM|yF)\b/.test(afterTok) && !sentenceStartAt(t.s) && i > 0 && toks[i - 1] && isNameTok(toks[i - 1]) && gapIsJoin(toks[i - 1], t)) {
        t.cls = 'ctxname'; t.why = 'residual-agesex-name';
      } else if (/\([ \t]*$/.test(beforeTok) && /^[ \t]*\)/.test(afterTok)) {
        let q = text.lastIndexOf('(', t.s) - 1; while (q >= 0 && /[ \t]/.test(text[q])) q--;
        const fq = fold(t.raw);
        if (q >= 0 && nameSpanAt[q] && !t.med && !NON_PERSON_DEPT_WORDS.has(fq) && !NEVER_NAME.has(fq)) { t.cls = 'ctxname'; t.why = 'residual-nickname'; }
      } else if (/\b(?:lives?|living|resides?|residing|moved|visiting|born|relocated|vive|reside|grew[ \t]+up)[ \t]+(?:in|from|near|en|at)[ \t]+$/i.test(beforeTok) || /^[ \t]+(?:county|parish|township|city|town|village)\b/i.test(afterTok)) {
        // strong place cues win even over clinical-list words ("lives in Glasgow", "moved from Addison", "Graves county")
        t.cls = 'ctxname'; t.why = 'residual-location-cue';
      } else if (!t.med && !sentenceStartAt(t.s) && /\b(?:at|from|to|in)[ \t]+$/.test(beforeTok)) {
        // "s/p CABG at Baptist", "transferred from Mercy", "lives in Buffalo": a capitalized ordinary word
        // right after a place preposition is a place name (facility/city).
        const fw = fold(t.raw);
        if (!COMMON_NON_NAME_CAPS.has(fw) && !NON_PERSON_DEPT_WORDS.has(fw) && !MEDICAL_SAFE_WORDS.has(fw)) { t.cls = 'ctxname'; t.why = 'residual-location-cue'; }
      }
    });
    // City words right before a state abbreviation ("Window Rock AZ", "Coral Gables, FL 33134")
    const STATE_SAFE_CTX = /^(?:IN|OR|ME|MD|PA|CO|MS|OK|DE|HI|ID|LA|MA|AL|GA|MO|NE|SC|OH|AR|CT|VA|WA)$/; // also clinical abbreviations
    const reCitySt = /\b((?:[A-Z][a-z\u00C0-\u024F'’]+[ \t]+){0,2}[A-Z][a-z\u00C0-\u024F'’]+),?[ \t]+([A-Z]{2})(?=[ \t]*(?:\d{5}|[.,;)]|$|\[))/gm;
    while ((pm = reCitySt.exec(text)) !== null) {
      if (!US_STATES.has(fold(pm[2]))) continue;
      const zipFollows = /^[ \t]*\d{5}/.test(text.slice(pm.index + pm[0].length, pm.index + pm[0].length + 8)) || /^[ \t]*\[ADDRESS\]/.test(text.slice(pm.index + pm[0].length));
      if (STATE_SAFE_CTX.test(pm[2]) && !zipFollows && !/,[ \t]+[A-Z]{2}$/.test(pm[0])) continue;
      const words = pm[1].split(/[ \t]+/);
      let off = pm.index;
      words.forEach(w => {
        const ws = text.indexOf(w, off); off = ws + w.length;
        const fw = fold(w);
        if (COMMON_NON_NAME_CAPS.has(fw) || MEDICAL_SAFE_WORDS.has(fw) || lex.med.has(fw)) return;
        const ti = tokAt.get(ws);
        if (ti !== undefined && toks[ti].free) { toks[ti].cls = 'ctxname'; toks[ti].why = 'residual-location-cue'; }
      });
    }
    // Capitalized word right after an address span ("Lives [ADDRESS] Plantation") and ZIPs after a place
    toks.forEach((t, i) => {
      if (!t.free || !/^[A-Z][a-z]+$/.test(t.raw) || t.med) return;
      const before = text.slice(Math.max(0, t.s - 4), t.s);
      let q = t.s - 1; while (q >= 0 && /[ \t,]/.test(text[q])) q--;
      if (q >= 0 && mask[q] && spans.some(sp => sp.type === 'ADDRESS' && sp.end === q + 1) && /^[ \t,]*$/.test(text.slice(q + 1, t.s)) && before.length) {
        t.cls = 'ctxname'; t.why = 'residual-location-cue';
      }
    });
    // lowercase dictation "chase sterling 52 yo m", "pt tyrone banks 49 yo"
    const reLowerNameAge = /(?:^|[.;|\n]\s*|\b(?:pt|patient|mr|mrs|ms)\s+)([a-z]{2,})\s+([a-z]{2,})(?:\s+[a-z]\.?)?\s+\d{1,3}\s*(?:yo|y\/o|y\.o\.|yr|m|f)\b/g;
    while ((pm = reLowerNameAge.exec(text)) !== null) {
      const a = pm[1], b = pm[2];
      if (!(isNameWord(a) || isNameWord(b))) continue;
      if (lex.med.has(a) || lex.med.has(b) || RESIDUAL_STOP.has(a) || RESIDUAL_STOP.has(b)) continue;
      const ia = pm.index + pm[0].indexOf(a + ' ' ) ; const ib = text.indexOf(b, ia + a.length);
      markTok(ia, 'residual-lower-name-age'); markTok(ib, 'residual-lower-name-age');
    }
    // ---- 5C2. Residual co-reference: a word once read as a name is a name everywhere in this note
    const nameForms = new Map();
    toks.forEach(t => {
      if (!t.free || !(t.cls === 'name' || t.cls === 'ctxname')) return;
      const f = fold(t.raw).replace(/['’]s$/, '');
      const rec = nameForms.get(f) || { cap: false, low: false };
      if (/^[A-Z\u00C0-\u00DE]/.test(t.raw)) rec.cap = true; else rec.low = true;
      nameForms.set(f, rec);
    });
    if (nameForms.size) {
      toks.forEach(t => {
        if (!t.free || !(t.cls === 'overlap' || (t.cls === 'keep' && /^[A-Z]/.test(t.raw)))) return;
        const f = fold(t.raw).replace(/['’]s$/, '');
        const rec = nameForms.get(f);
        if (rec && t.cls === 'keep' && !rec.cap) return;
        if (!rec) return;
        const isCapT = /^[A-Z\u00C0-\u00DE]/.test(t.raw);
        if ((isCapT && (rec.cap || rec.low)) || (!isCapT && rec.low && !RESIDUAL_STOP.has(f))) {
          if (!((t.med || t.epo) && isFollowedByEponymNoun(text, t.s + t.raw.replace(/['’]s$/i, '').length))) { t.cls = 'ctxname'; t.why = 'residual-coref'; }
        }
      });
    }
    // ---- 5C3. Named facilities by trailing type word ("Pacific Gardens SNF", "Methodist ED", "Sunrise Manor")
    const FAC_TAIL_LOWER = /^(?:snf|alf|ltach|manor|gardens|nursing|rehab|hospital|pharmacy|church|iglesia|school|clinic|hospice|village|lodge|estates|terrace)$/;
    for (let i = 1; i < toks.length; i++) {
      const tail = toks[i];
      if (!FAC_TAIL_LOWER.test(tail.raw) || !tail.free) continue;
      const p1 = toks[i - 1];
      if (!p1 || !p1.free || !/^[a-z]+$/.test(p1.raw) || !gapIsJoin(p1, tail) || / ,/.test(text.slice(p1.e, tail.s))) continue;
      const pf = fold(p1.raw);
      if (RESIDUAL_STOP.has(pf) || NON_PERSON_DEPT_WORDS.has(pf) || MEDICAL_SAFE_WORDS.has(pf) || lex.med.has(pf) || /^(?:call|calls|called|see|seen|visit|visits|go|went|return|returns|attend|attends|f\/u|follow|nursing|rehab|the|a|an|to|from|at|in|of|home|primary|urgent|surgical|medical|community|general|regional|memorial|children|dialysis|wound|cancer|heart|private|public|local|nearby|her|his|their|our|my|your)$/.test(pf)) continue;
      let first = i - 1;
      const p2 = toks[i - 2];
      if (p2 && p2.free && /^[a-z]+$/.test(p2.raw) && gapIsJoin(p2, p1) && !RESIDUAL_STOP.has(fold(p2.raw)) && !/^(?:from|to|at|in|on|via|per|the|a|an|her|his|their|our)$/.test(p2.raw) && !lex.med.has(fold(p2.raw))) first = i - 2;
      const s = toks[first].s, e = tail.e;
      out.push({ start: s, end: e, type: 'FACILITY', priority: 62, reason: 'residual-facility-lower', text: text.slice(s, e), entityKey: 'FACILITY:' + fold(text.slice(s, e)) });
      for (let k = first; k <= i; k++) toks[k].free = false;
      for (let k = s; k < e; k++) mask[k] = 1;
    }
    const FAC_TAIL = /^(?:SNF|ALF|LTAC|LTACH|IRF|Manor|Gardens?|Village|Pavilion|Nursing|Rehab|Rehabilitation|Hospital|Clinic|Hospice|Center|Centre|ED|ER|Medical|Health|Healthcare|Living|Care|Home|House|Place|Lodge|Terrace|Court|Estates|Pointe|Commons|Towers|Residences?|Pharmacy|Church|School|College|University|Academy|Elementary|Institute)$/;
    for (let i = 1; i < toks.length; i++) {
      const tail = toks[i];
      if (!FAC_TAIL.test(tail.raw)) continue;
      let j = i - 1, first = -1, qualifies = false;
      while (j >= 0) {
        const pj = toks[j];
        const gap = text.slice(pj.e, toks[j + 1].s);
        if (/[\r\n]/.test(gap) || gap.length > 3 || !/^[ \t&.'’-]*$/.test(gap)) break;
        if (!(/^[A-Z][a-z\u00C0-\u024F'’]+$/.test(pj.raw) || /^(?:St|Mt|of|the|de|del|la)$/.test(pj.raw) || FAC_TAIL.test(pj.raw))) break;
        const pf = fold(pj.raw).replace(/['’]s$/, '');
        if (j < i - 1 && sentenceStartAt(pj.s) && COMMON_NON_NAME_CAPS.has(pf)) break;
        if (/^(?:from|to|at|in|on|via|per|transferred|admitted|discharged|seen|the)$/i.test(pj.raw) && j === i - 1) break;
        if (/^(?:from|to|at|in|on|via|per|transferred|admitted|discharged|seen)$/i.test(pj.raw)) break;
        if (!FAC_TAIL.test(pj.raw) && !/^(?:St|Mt|of|the|de|del|la)$/.test(pj.raw) && !NON_PERSON_DEPT_WORDS.has(pf) && !MEDICAL_SAFE_WORDS.has(pf) && !COMMON_NON_NAME_CAPS.has(pf) && !lex.med.has(pf)) qualifies = true;
        first = j;
        j--;
      }
      if (first < 0 || !qualifies) continue;
      while (first < i && /^(?:of|the|de|del|la)$/.test(toks[first].raw)) first++;
      const s = toks[first].s, e = tail.e;
      let blocked = false, absorbs = false;
      for (let k = s; k < e; k++) {
        if (placeSpanAt[k] || nameSpanAt[k]) absorbs = true;
        if (mask[k] && !nameSpanAt[k] && !placeSpanAt[k]) { blocked = true; break; }
      }
      if (blocked) continue;
      // a facility name that swallows a partial place match ("Coral" in "Coral Way Manor") must win,
      // or the rest of the name leaks
      out.push({ start: s, end: e, type: 'FACILITY', priority: absorbs ? 99 : 62, reason: 'residual-facility-tail', text: text.slice(s, e), entityKey: 'FACILITY:' + fold(text.slice(s, e)) });
      for (let k = first; k <= i; k++) toks[k].free = false;
      for (let k = s; k < e; k++) mask[k] = 1;
    }

    const reFacHead = /\b(?:Hospital|Cl[ií]nica|Centro[ \t]+M[eé]dico|Hospicio|Iglesia|Templo|Parroquia|Colegio|Escuela|Academia|Universidad|Panader[ií]a|Farmacia|Restaurante|Cafeter[ií]a|Supermercado|Villa|Residencial|Jardines|Hogar|Casa)(?:[ \t]+(?:de|del|la|las|los|el|y|San|Santa|Santo|St\.?|[A-Z\u00C0-\u00DE][a-z\u00C0-\u024F'’]+)){1,6}/g;
    while ((pm = reFacHead.exec(text)) !== null) {
      let str = pm[0];
      // trim trailing particles and generic clinical words ("Hospital San Rafael de los Cayos" stays; "Villa 12A" never matched)
      str = str.replace(/(?:[ \t]+(?:de|del|la|las|los|el|y))+$/, '');
      const words = str.split(/[ \t]+/);
      if (words.length < 2) continue;
      const firstWordAfter = fold(words[1]);
      if (NEVER_NAME.has(firstWordAfter) || NON_PERSON_DEPT_WORDS.has(firstWordAfter) || MEDICAL_SAFE_WORDS.has(firstWordAfter)) continue;
      const s0 = pm.index, e0 = s0 + str.length;
      let blocked = false;
      for (let k = s0; k < e0; k++) if (mask[k] && !nameSpanAt[k] && !placeSpanAt[k]) { blocked = true; break; }
      if (blocked) continue;
      out.push({ start: s0, end: e0, type: 'FACILITY', priority: 99, reason: 'residual-facility-head', text: str, entityKey: 'FACILITY:' + fold(str) });
      toks.forEach(t => { if (t.s >= s0 && t.e <= e0) t.free = false; });
      for (let k = s0; k < e0; k++) mask[k] = 1;
    }

    // ---- 5D. Initials adjacent to a redacted name ("J. Smith", "Smith, J.", "R Patel")
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (!t.free || t.cls !== 'keep' || !/^[A-Z]$/.test(t.raw)) continue;
      if (t.s > 0 && /[0-9]/.test(text[t.s - 1])) continue; // "67M", "2L", "4F" are age/sex or units, never initials
      const prev = toks[i - 1], next = toks[i + 1];
      const nearNext = next && /^\.?[ \t]+$/.test(text.slice(t.e, next.s)) && isRedactedTok(next);
      const nearPrev = prev && /^,?[ \t]+$/.test(text.slice(prev.e, t.s)) && isRedactedTok(prev);
      if (nearNext || nearPrev) {
        t.cls = 'ctxname'; t.why = 'residual-initial';
        if (text[t.e] === '.') t.e += 1;
      }
    }

    toks.forEach(t => {
      if (!t.free) return;
      if (t.cls === 'ctxname' && t.why === 'residual-location-cue') {
        out.push({ start: t.s, end: t.e, type: 'LOCATION', priority: 60, reason: t.why, text: text.slice(t.s, t.e), entityKey: 'LOCATION:' + fold(text.slice(t.s, t.e)) });
      } else if (t.cls === 'name' || t.cls === 'ctxname') {
        out.push({ start: t.s, end: t.e, type: 'NAME', priority: 60, reason: t.why, text: text.slice(t.s, t.e), entityKey: 'NAME:' + fold(text.slice(t.s, t.e)).replace(/['’]s$/, '') });
      } else if (t.cls === 'unknown') {
        out.push({ start: t.s, end: t.e, type: 'REDACTED', priority: 60, reason: t.why, text: text.slice(t.s, t.e), entityKey: 'REDACTED:' + fold(text.slice(t.s, t.e)).replace(/['’]s$/, '') });
      }
    });
    // 5-digit ZIP immediately after a place we just redacted ("vive en Kendall 33183")
    const placeEnds = new Set(out.filter(o => o.type === 'LOCATION' || o.type === 'ADDRESS' || o.type === 'FACILITY' || o.type === 'NAME' || o.type === 'REDACTED').map(o => o.end));
    spans.forEach(sp => { if (sp.type === 'LOCATION' || sp.type === 'ADDRESS') placeEnds.add(sp.end); });
    const reZip5 = /(?<![\d-])\d{5}(?:-\d{4})?(?![\d-])/g;
    while ((pm = reZip5.exec(text)) !== null) {
      const s = pm.index, e = s + pm[0].length;
      if (!isFree(s, e)) continue;
      let q = s - 1; while (q >= 0 && /[ \t,]/.test(text[q])) q--;
      if (q < 0 || !placeEnds.has(q + 1)) continue;
      out.push({ start: s, end: e, type: 'ADDRESS', priority: 70, reason: 'residual-zip-after-place', text: pm[0], entityKey: 'ADDRESS:' + pm[0] });
    }
    if (opts.debug) opts.debug.tokens = toks.map(t => ({ raw: t.raw, cls: t.cls, why: t.why, free: t.free }));
    return out;
  }

  // Meditech/Epic copy-paste often runs fields together ("555-0162Grandson:", "#31904Email /", "5 days.HPI:").
  // Insert a space at those seams so patterns and word checks see separate tokens. Conservative: only after
  // a digit run that starts a token, a closing bracket, a sentence period, or before a known field label.
  const FIELD_LABELS = 'Allergies|Relatives|Address|Phone|Email|Portal|Device|PCP|Author|Findings|Interval History|Chief Complaint|HPI|Exam|Assessment|Plan|Daughter|Son|Grandson|Granddaughter|Sister-in-law|Brother-in-law|Sister|Brother|Mother|Father|Wife|Husband|Spouse|Home Aide|Facility|Department|Encounter Type|Patient Name|DOB|MRN|CSN|FIN|Follow-Up|Course Summary|Discharge Summary|Cardiology Consultation|Nephrology Consultation|Contacts|Medications|Labs|Imaging|Vitals|DAY';
  const RE_GLUE_LABEL = new RegExp('(?<=[a-z0-9\\)\\]\\.\\u00C0-\\u024F])(?=(?:' + FIELD_LABELS + ')(?::|\\s|\\s*[—-]\\s*\\d))', 'g');
  function normalizeGlued(str) {
    return String(str ?? '')
      .replace(/(?<![A-Za-z])(\d+(?:[.,]\d+)?)(?=[A-Z][a-z]{2,}|[A-Z]{2,}[:\s])/g, '$1 ')   // 0162Grandson, 552019PCP:
      .replace(/(?<=[\)\]])(?=[A-Z][a-z]{2,}|[A-Z]{2,}:)/g, ' ')                               // ...Female)DOB / Age
      .replace(/(?<=[a-z])\.(?=[A-Z][A-Za-z]{1,})/g, '. ')                                      // days.HPI:
      .replace(/([A-Z]{2,})(?=[A-Z][a-z]{2,})/g, '$1 ')                                          // IDENTIFIERSPatient, PODaily
      .replace(/\b[A-Za-z]*[a-z]{3,}[A-Z][a-z]{3,}[A-Za-z]*\b/g, w => {                       // StatusSodium, morningEntresto
        const lx = getLexicon();
        const f = fold(w);
        if (lx && (lx.med.has(f) || lx.en.has(f) || lx.enx.has(f))) return w;                    // LifeVest, MitraClip
        return w.replace(/([a-z]{3,})(?=[A-Z][a-z]{3,})/g, '$1 ');
      })
      .replace(RE_GLUE_LABEL, ' ');                                                             // MoraAllergies:
  }

  // ---------------- Multi-Pass Deterministic PHI Scanner ----------------
  function scan(rawText, options) {
    const text = normalizeGlued(rawText);
    const opts = options || {};
    const extraNames = Array.isArray(opts.extraNames) ? opts.extraNames : (opts.extraNames ? [opts.extraNames] : []);
    const customRedact = Array.isArray(opts.customRedact) ? opts.customRedact : [];
    const allowList = new Set((Array.isArray(opts.allowList) ? opts.allowList : []).map(fold).filter(Boolean));
    const candidates = [];

    if (!text.trim()) return { text, spans: [] };

    function pushSpan(start, end, type, priority, reason, entityKey) {
      if (start < 0 || end <= start || end > text.length) return;
      const seg = text.slice(start, end);
      if (!seg.trim()) return;
      // Do not re-match existing placeholders
      if (/^\[\[[A-Z0-9_]+\]\]$/.test(seg) || /^\[[A-Z0-9_+]+\]$/.test(seg)) return;
      if (allowList.has(fold(seg.trim()))) return;
      candidates.push({
        start,
        end,
        type,
        text: seg,
        priority,
        reason: reason || type,
        entityKey: entityKey || (type + ':' + fold(seg.trim().replace(/\s+/g, ' ')))
      });
    }

    let m;

    // ========== PASS 1: HIGH-CONFIDENCE STRUCTURED IDENTIFIERS ==========
    // 1A. Emails (Priority 100 - protects email domains/usernames from splitting)
    const reEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
    while ((m = reEmail.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'EMAIL', 100, 'email-pattern');
    }

    // 1B. SSN (Priority 100)
    const reSsn = /\b\d{3}-\d{2}-\d{4}\b/g;
    while ((m = reSsn.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'SSN', 100, 'ssn-dashed');
    }
    const reSsnLabeled = /\b(?:SSN|Social\s+Security(?:\s+(?:Number|No|#))?)\s*(?::|#|=|\s)\s*(\d{3}[-\s]?\d{2}[-\s]?\d{4})\b/gi;
    while ((m = reSsnLabeled.exec(text)) !== null) {
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      pushSpan(valStart, valStart + m[1].length, 'SSN', 100, 'ssn-labeled');
    }

    // 1C. URLs (Priority 98)
    const reUrl = /\b(?:https?:\/\/[^\s<>"')\]]+|www\.[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:\/[^\s<>"')\]]*)?)/gi;
    while ((m = reUrl.exec(text)) !== null) {
      let end = m.index + m[0].length;
      while (end > m.index && /[.,;:!?)]/.test(text[end - 1])) end--;
      pushSpan(m.index, end, 'URL', 98, 'url-pattern');
    }

    // 1D. IPv4 / IPv6 addresses (Priority 97)
    const reIpv4 = /\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g;
    while ((m = reIpv4.exec(text)) !== null) {
      const octets = [m[1], m[2], m[3], m[4]].map(Number);
      const prevCh = text[m.index - 1] || '', nextCh = text[m.index + m[0].length] || '', next2 = text.slice(m.index + m[0].length, m.index + m[0].length + 2);
      const glued = /[\d.]/.test(prevCh) || /^\.\d/.test(next2) || [m[1], m[2], m[3], m[4]].some(o => o.length > 1 && o[0] === '0');
      if (!glued && octets.every(n => n >= 0 && n <= 255)) {
        // Avoid e.g. version numbers or weird clinical things unless preceded by IP cue or 4 real octets
        const before = text.slice(Math.max(0, m.index - 20), m.index);
        if (/\b(?:IP|addr|host|server|workstation|client|from|@)\s*[:=]?\s*$/i.test(before) || octets[0] >= 10) {
          pushSpan(m.index, m.index + m[0].length, 'IP', 97, 'ipv4-pattern');
        }
      }
    }

    // 1E. DOB (Priority 96 - emits ONLY the date value so label remains readable)
    const reDob = new RegExp(
      '\\b(?:DOB|Date\\s+of\\s+Birth|Birthdate|Birth\\s+Date|D\\.O\\.B\\.|Born(?:\\s+on)?)(?:\\s*\\/\\s*Age)?\\s*[:=]?\\s*(' +
      '\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.](?:19|20)?\\d{2}|' +
      '(?:19|20)\\d{2}-\\d{1,2}-\\d{1,2}|' +
      MONTH_MAP + '\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{2,4})?|' +
      '\\d{1,2}[-\\s]+' + MONTH_MAP + '[-\\s]+(?:19|20)?\\d{2}' +
      ')',
      'gi'
    );
    while ((m = reDob.exec(text)) !== null) {
      const val = m[1];
      const valStart = m.index + m[0].lastIndexOf(val);
      pushSpan(valStart, valStart + val.length, 'DOB', 96, 'dob-labeled');
    }

    // 1F. Labeled Medical Record, Account, Encounter, Policy, NPI, DEA, License, Device Serial IDs (Priority 95)
    const reIds = /\b(MRN|Medical\s+Record(?:\s+(?:Number|No|#))?|FIN|CSN|HAR|Account(?:\s*(?:#|No\.?|Number|ID))?|Acct(?:\s*(?:#|No\.?|Number|ID))?|Encounter(?:\s*(?:#|No\.?|Number|ID))?|Visit(?:\s*(?:#|No\.?|Number|ID))?|Episode(?:\s*(?:#|No\.?|ID))?|Policy(?:\s*(?:#|No\.?|Number|ID))?|Member(?:\s*(?:#|No\.?|ID))?|Subscriber(?:\s*(?:#|No\.?|ID))?|Group(?:\s*(?:#|No\.?|ID))|Insurance(?:\s*(?:#|No\.?|ID))|Medicaid(?:\s*(?:#|No\.?|ID))?|Medicare(?:\s*(?:#|No\.?|ID))?|Chart(?:\s*(?:#|No\.?|ID))?|Patient\s+ID|Pt\s+ID|NPI|DEA|License(?:\s*(?:#|No\.?|Number))?|DL(?:\s*(?:#|No\.?))?|VIN|Plate(?:\s*(?:#|No\.?))?|Device\s+(?:ID|Serial(?:\s*(?:#|No\.?|Number))?)|Serial(?:\s*(?:#|No\.?|Number))?|S\/N|UDI|Badge(?:\s*(?:#|No\.?))?|Employee\s+ID)\s*(?::|#|=|\s)\s*([A-Za-z0-9][A-Za-z0-9-]{3,28})\b/gi;
    while ((m = reIds.exec(text)) !== null) {
      const val = m[2];
      // Do not scrub clinical words that accidentally follow "Visit" or "Group" unless they contain digits or look like an ID
      const lblLower = m[1].toLowerCase();
      if (!/\d/.test(val)) continue; // a real identifier value always carries digits ("License plate", "Medicaid pending" are not IDs)
      if (/^(?:mrn|fin|csn|har|npi|dea|vin|udi|s\/n)$/i.test(lblLower) && !/\d/.test(val) && val.length < 5) continue;
      const valStart = m.index + m[0].lastIndexOf(val);
      pushSpan(valStart, valStart + val.length, 'MRN', 95, 'id-labeled:' + m[1].trim());
    }

    // 1G. Phone & Fax Numbers (Priority 94)
    // Formatted US/Intl phones
    const rePhoneFmt = /(?:\+?1[-.\s]?)?(?:\(\d{3}\)[-.\s]?|\b\d{3}[-.])\d{3}[-.\s]\d{4}(?:\s*(?:ext\.?|x)\s*\d{1,5})?(?!\d)/gi;
    while ((m = rePhoneFmt.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'PHONE', 94, 'phone-formatted');
    }
    // Labeled phones/faxes/pagers/callbacks (catches unformatted 10-digit like Phone: 3055550192 or Callback 3055550192)
    const rePhoneLabeled = /\b(?:Phone|Tel(?:ephone)?|Cell|Mobile|Home\s+Phone|Work\s+Phone|Fax|Pager|Call\s*back|Callback|Contact\s*(?:#|Number|Phone)?|Emergency\s*(?:#|Phone)|Ph)\s*(?::|#|=|\s)\s*(\+?1?[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}(?:\s*(?:ext\.?|x)\s*\d{1,5})?|\d{10})(?!\d)/gi;
    while ((m = rePhoneLabeled.exec(text)) !== null) {
      const val = m[1];
      const valStart = m.index + m[0].lastIndexOf(val);
      pushSpan(valStart, valStart + val.length, 'PHONE', 94, 'phone-labeled');
    }

    // 1H. Ages >= 90 (Priority 92 - explicit age context ONLY; never HR 94, BP 96/62, 95% SpO2, Room 92)
    const reAgeSex90 = /\b(9\d|1[01]\d)[ \t]*([MF])\b/g;
    while ((m = reAgeSex90.exec(text)) !== null) {
      const before = text.slice(Math.max(0, m.index - 16), m.index);
      if (/\b(?:Room|Rm|Bed|Case|Unit|Floor|Ward|Dose|HR|BP|SpO2|O2|EF)[ \t]*$/i.test(before)) continue;
      pushSpan(m.index, m.index + m[1].length, 'AGE', 92, 'age90-agesex');
    }
    const reAgeWords90 = /\b(9\d|1[01]\d)(?=[ \t]*(?:-[ \t]*year-old|[ \t]+years?[ \t]+old|[ \t]*-?[ \t]*yo\b|[ \t]*-?[ \t]*y\/o\b|[ \t]+yrs?[ \t]+old))/gi;
    while ((m = reAgeWords90.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[1].length, 'AGE', 92, 'age90-words');
    }
    const reAgeLabeled90 = /\bAge[ \t]*[:=]?[ \t]*(9\d|1[01]\d)\b/gi;
    while ((m = reAgeLabeled90.exec(text)) !== null) {
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      pushSpan(valStart, valStart + m[1].length, 'AGE', 92, 'age90-labeled');
    }

    // ========== PASS 2: ADDRESSES, LOCATIONS & HEALTHCARE FACILITIES ==========
    // 2A. Labeled Addresses & ZIPs (Priority 93)
    const reAddrLabeled = /(^|[\r\n])\s*(?:Home\s+Address|Street\s+Address|Mailing\s+Address|Address|Residence)\s*:\s*([^\r\n]+)/gim;
    while ((m = reAddrLabeled.exec(text)) !== null) {
      const val = m[2].trim();
      const valStart = m.index + m[0].indexOf(m[2]);
      pushSpan(valStart, valStart + val.length, 'ADDRESS', 93, 'address-labeled');
    }
    const reZipLabeled = /\b(?:ZIP(?:\s+Code)?|Postal\s+Code)\s*[:=]\s*(\d{5}(?:-\d{4})?)\b/gi;
    while ((m = reZipLabeled.exec(text)) !== null) {
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      pushSpan(valStart, valStart + m[1].length, 'ADDRESS', 93, 'zip-labeled');
    }
    // P.O. Box
    const rePoBox = /\bP\.?\s*O\.?\s+Box\s+\d+(?:,\s*[A-Z][A-Za-z.\s]{1,24},\s*[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?)?\b/gi;
    while ((m = rePoBox.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'ADDRESS', 93, 'po-box');
    }
    // Street Address (with optional trailing Apt/Unit and optional , City, ST ZIP)
    const reStreet = /\b\d{1,6}[ \t]+(?:[NSEW]\.?[ \t]+)?[A-Z0-9][A-Za-z0-9'’.-]+(?:[ \t]+[A-Z0-9][A-Za-z0-9'’.-]+){0,3}[ \t]+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Way|Parkway|Pkwy|Circle|Cir|Place|Pl|Terrace|Ter|Highway|Hwy|Trail|Trl|Loop|Pike)\.?(?:[ \t]*,?[ \t]*(?:Apt|Apartment|Suite|Ste|Unit|Bldg|Lot|#)[ \t]*[A-Za-z0-9-]+)?(?:[ \t]*,[ \t]*[A-Z][A-Za-z. \t]{1,24},[ \t]*[A-Z]{2}(?:[ \t]+\d{5}(?:-\d{4})?)?)?\b/g;
    while ((m = reStreet.exec(text)) !== null) {
      // Guard against "10 mg IV Dr" or clinical false hits (rare because suffix list is full road words, except Dr/St/Ct)
      const before = text.slice(Math.max(0, m.index - 15), m.index);
      if (/\b(?:BP|HR|EF|Cr|K|Na|Mg|dose)[ \t]*$/i.test(before)) continue;
      // If ended with "Dr" and starts with small number followed by clinician context, verify street word isn't "Dr. Name"
      if (/\bDr\.$/.test(m[0]) && /^\d{1,3}[ \t]+/.test(m[0])) {
        const after = text.slice(m.index + m[0].length, m.index + m[0].length + 20);
        if (/^[ \t]*[A-Z][a-z]+/.test(after)) continue;
      }
      pushSpan(m.index, m.index + m[0].length, 'ADDRESS', 93, 'street-address');
    }
    // City, ST ZIP (validated against US_STATES)
    const reCityStateZip = /\b([A-Z][A-Za-z.'-]+(?:[ \t]+[A-Z][A-Za-z.'-]+){0,2}),[ \t]*([A-Z]{2})[ \t]+(\d{5}(?:-\d{4})?)\b/g;
    while ((m = reCityStateZip.exec(text)) !== null) {
      if (US_STATES.has(fold(m[2])) && !MEDICAL_SAFE_WORDS.has(fold(m[1]))) {
        pushSpan(m.index, m.index + m[0].length, 'ADDRESS', 92, 'city-state-zip');
      }
    }

    // 2B. Locations: City, ST and preposition + known US_CITIES (Priority 89)
    const reCityState = /\b([A-Z][A-Za-z.'-]+(?:[ \t]+[A-Z][A-Za-z.'-]+){0,2}),[ \t]*([A-Z]{2})\b/g;
    while ((m = reCityState.exec(text)) !== null) {
      if (US_STATES.has(fold(m[2])) && !MEDICAL_SAFE_WORDS.has(fold(m[1])) && !COMMON_NON_NAME_CAPS.has(fold(m[1]))) {
        pushSpan(m.index, m.index + m[0].length, 'LOCATION', 89, 'city-state');
      }
    }
    // Known US cities (multi-word or single-word Title-Cased)
    const reCityCue = /\b(?:lives?[ \t]+in|living[ \t]+in|resides?[ \t]+in|born[ \t]+in|located[ \t]+in|transferred[ \t]+from|from|in|near|to)[ \t]+([A-Z][A-Za-z.'-]+(?:[ \t]+[A-Z][A-Za-z.'-]+){0,2})\b/g;
    while ((m = reCityCue.exec(text)) !== null) {
      const candidateCity = m[1].trim();
      const fCity = fold(candidateCity);
      if (US_CITIES.has(fCity)) {
        const valStart = m.index + m[0].lastIndexOf(candidateCity);
        pushSpan(valStart, valStart + candidateCity.length, 'LOCATION', 89, 'city-lexicon-cue');
      } else {
        // Try first 2 words or first 1 word
        const w = candidateCity.split(/[ \t]+/);
        for (let len = Math.min(w.length, 2); len >= 1; len--) {
          const sub = w.slice(0, len).join(' ');
          if (US_CITIES.has(fold(sub))) {
            const valStart = m.index + m[0].indexOf(sub);
            pushSpan(valStart, valStart + sub.length, 'LOCATION', 89, 'city-lexicon-sub');
            break;
          }
        }
      }
    }

    // 2C. Facilities / Hospitals / SNFs / Clinics / Rehab / Assisted Living (Priority 90)
    const reFacility = new RegExp(
      '\\b((?:[A-Z][A-Za-z0-9\'’.-]+|St\\.|Mt\\.|of|and|&|for|at|in|the)(?:[ \\t]+(?:[A-Z][A-Za-z0-9\'’.-]+|St\\.|Mt\\.|of|and|&|for|at|in|the)){0,5}[ \\t]+' + FACILITY_SUFFIX_RE + ')\\b',
      'g'
    );
    while ((m = reFacility.exec(text)) !== null) {
      let spanText = m[1];
      let spanStart = m.index;
      // Trim leading lowercase connectors or non-facility verbs/section words ("Transferred from Memorial Regional Hospital" -> "Memorial Regional Hospital")
      const leadWords = spanText.split(/\s+/);
      let cut = 0;
      while (cut < leadWords.length - 1) {
        const w = leadWords[cut];
        const fw = fold(w);
        if (/^(?:of|and|&|for|at|in|the)$/.test(fw) || /^(?:Transferred|Admitted|Discharged|Referred|Followed|Seen|Cleared|Room|Patient|From|To|At|In|On|Via|Per)$/i.test(w)) {
          spanStart += w.length + (text.slice(spanStart + w.length).match(/^\s+/)?.[0]?.length || 1);
          cut++;
        } else {
          break;
        }
      }
      spanText = text.slice(spanStart, m.index + m[1].length).trim();
      const firstWord = spanText.split(/\s+/)[0] || '';
      const wordsInSpan = spanText.split(/\s+/);
      // Require >= 2 words, OR known facility prefix + suffix, and avoid pure clinical generic like "Cardiology Clinic" / "Urgent Care"
      if (wordsInSpan.length >= 2) {
        const lowBody = wordsInSpan.slice(0, -1).map(w => fold(w)).join(' ');
        const isGenericClinical = /^(?:cardiology|nephrology|neurology|pulmonology|primary care|internal medicine|family medicine|urgent|outpatient|wound|anticoagulation|heart failure|hf|ep|gi|pain|sleep|rehab|nursing|skilled nursing|assisted living|medical|surgical|general|community)$/.test(lowBody);
        if (!isGenericClinical && !COMMON_NON_NAME_CAPS.has(fold(firstWord)) || /^(?:Mount|Mt\.?|Saint|St\.?|Memorial|Mercy|Baptist|Jackson|Cleveland|Mayo|Johns|Kaiser|Advocate|AdventHealth|Northwell|Mount|NewYork|Emory|Vanderbilt|Stanford|Cedar|Cedars|Sunrise|Kindred|Palmetto|Aventura|Kendall|Holy|Broward|Larkin|Sylvester|Nicklaus|Rush|Duke|Sentara|Inova|HCA|VA)\b/i.test(firstWord)) {
          pushSpan(spanStart, m.index + m[1].length, 'FACILITY', 90, 'facility-suffix');
        }
      }
    }
    // Well-known facility aliases
    if (NAMED_FACILITY_ALIASES.length) {
      const reAliases = new RegExp('\\b(?:' + NAMED_FACILITY_ALIASES.map(escapeRegex).join('|') + ')\\b', 'g');
      while ((m = reAliases.exec(text)) !== null) {
        pushSpan(m.index, m.index + m[0].length, 'FACILITY', 90, 'facility-alias');
      }
    }
    // Employer / Workplace / School cues ("works at Coral Gables High School", "worked at Publix Super Markets")
    const reEmployer = new RegExp(
      '\\b(?:[Ww]orks?|[Ww]orked|[Ee]mployed|[Rr]etired|[Aa]ttends?|[Tt]eacher|[Mm]anager|[Nn]urse|[Ee]ngineer)[ \\t]+(?:as[ \\t]+(?:a|an)[ \\t]+[a-z]+[ \\t]+)?(?:at|for|by|from)[ \\t]+(' + CAP_TOK + '(?:[ \\t]+' + CAP_TOK + '){1,4})\\b',
      'g'
    );
    while ((m = reEmployer.exec(text)) !== null) {
      const cand = m[1].trim();
      const firstF = fold(cand.split(/[ \t]+/)[0]);
      if (!MEDICAL_SAFE_WORDS.has(firstF) && !COMMON_NON_NAME_CAPS.has(firstF)) {
        const valStart = m.index + m[0].lastIndexOf(m[1]);
        pushSpan(valStart, valStart + cand.length, 'FACILITY', 89, 'employer-workplace-cue');
      }
    }

    // ========== PASS 3: EXACT DATES & TIMESTAMPS ==========
    // 3A. Numeric MM/DD/YYYY or MM/DD/YY with optional timestamp
    const reDateSlashFull = /\b(\d{1,2})\/(\d{1,2})\/((?:19|20)?\d{2})(?:[ \t]+(?:at[ \t]+)?\d{1,2}:\d{2}(?::\d{2})?(?:[ \t]*(?:AM|PM|EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC))?)?\b/gi;
    while ((m = reDateSlashFull.exec(text)) !== null) {
      if (validMonthDay(m[1], m[2])) {
        pushSpan(m.index, m.index + m[0].length, 'DATE', 90, 'date-slash-full', 'DATE:' + m[0].trim());
      }
    }
    // Month/Year MM/YYYY (HIPAA Safe Harbor forbids exact month)
    const reDateMonthYear = /\b(0?[1-9]|1[0-2])\/((?:19|20)\d{2})\b/g;
    while ((m = reDateMonthYear.exec(text)) !== null) {
      if (!isClinicalFractionContext(text, m.index, m.index + m[0].length)) {
        pushSpan(m.index, m.index + m[0].length, 'DATE', 89, 'date-month-year', 'DATE:' + m[0]);
      }
    }
    // 3B. ISO YYYY-MM-DD with optional timestamp
    const reDateIso = /\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})(?:[T \t]\d{1,2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2}|[ \t]*(?:AM|PM|[A-Z]{2,4}))?)?\b/gi;
    while ((m = reDateIso.exec(text)) !== null) {
      if (validMonthDay(m[2], m[3])) {
        pushSpan(m.index, m.index + m[0].length, 'DATE', 90, 'date-iso', 'DATE:' + m[0].trim());
      }
    }
    // 3C. Dashed MM-DD-YYYY or MM-DD-YY
    const reDateDash = /\b(\d{1,2})-(\d{1,2})-((?:19|20)?\d{2})\b/g;
    while ((m = reDateDash.exec(text)) !== null) {
      if (validMonthDay(m[1], m[2]) && !isClinicalFractionContext(text, m.index, m.index + m[0].length)) {
        pushSpan(m.index, m.index + m[0].length, 'DATE', 90, 'date-dash', 'DATE:' + m[0].trim());
      }
    }
    // 3D. Written dates: "March 14, 2026", "Mar 14", "14-Mar-2026", "14 March 2026"
    const reDateWritten1 = new RegExp('\\b' + MONTH_MAP + '\\.?[ \\t]+\\d{1,2}(?:st|nd|rd|th)?(?:,?[ \\t]+(?:19|20)\\d{2})?(?:[ \\t]+(?:at[ \\t]+)?\\d{1,2}:\\d{2}(?::\\d{2})?(?:[ \\t]*(?:AM|PM|EST|EDT|CST|CDT|PST|PDT))?)?\\b', 'gi');
    while ((m = reDateWritten1.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'DATE', 90, 'date-written-md', 'DATE:' + m[0].trim());
    }
    const reDateWritten2 = new RegExp('\\b\\d{1,2}[- ]+' + MONTH_MAP + '(?:[- ]+(?:19|20)\\d{2}|[- ]+\\d{2})\\b', 'gi');
    while ((m = reDateWritten2.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'DATE', 90, 'date-written-dmy', 'DATE:' + m[0].trim());
    }
    // 3E. Keyword-preceded or parenthesized/line-start MM/DD (strictly guarded against clinical ratios!)
    const reDateShortKw = /\b(?:admitted|adm|dc|d\/c|discharged|on|since|from|date|dated|ercp|cath|pci|cabg|tavr|stress|tte|tee|echo|ekg|ecg|labs?|bmp|cmp|cbc|cxr|ct|cta|mri|repeat|f\/u|followup|follow-up|visit|clinic|surgery|procedure|scheduled|started|held|stopped|presented|consult|seen|done|obtained|drawn|checked|reviewed|given|completed|ordered|planned|last|prior|tentative|goal|until|thru|through|before|after)(?:[ \t]+(?:urine|blood|sputum|stool|wound|trach|csf|bmp|cmp|cbc|ua|cxr|mri|ct|cta|tte|tee|ekg|ecg|labs?|echo|cath|pci|cabg|tavr|stress|xray|x-ray|trop(?:onin)?|cr|bnp|cultures?|panel)){0,2}[ \t]*:?[ \t]*(\d{1,2}\/\d{1,2})\b(?![ \t]*\/[ \t]*\d)/gi;
    while ((m = reDateShortKw.exec(text)) !== null) {
      const parts = m[1].split('/');
      if (!validMonthDay(parts[0], parts[1])) continue;
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      const valEnd = valStart + m[1].length;
      if (isClinicalFractionContext(text, valStart, valEnd)) continue;
      pushSpan(valStart, valEnd, 'DATE', 87, 'date-short-kw', 'DATE:' + m[1]);
    }
    // Parenthesized (04/12) or line-start 04/12:
    const reDateParen = /(?:^|[\r\n(\s])(\d{1,2}\/\d{1,2})(?=\s*(?:\)|:|[-–]\s+[A-Za-z]))/g;
    while ((m = reDateParen.exec(text)) !== null) {
      const parts = m[1].split('/');
      if (!validMonthDay(parts[0], parts[1])) continue;
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      const valEnd = valStart + m[1].length;
      if (isClinicalFractionContext(text, valStart, valEnd)) continue;
      pushSpan(valStart, valEnd, 'DATE', 86, 'date-short-delim', 'DATE:' + m[1]);
    }

    // 3E2. Clock times that carry a timezone or AM/PM ("03:45 EST", "09:00 AM") are timestamps of care events
    const reTimeStamp = /\b\d{1,2}:\d{2}(?::\d{2})?[ \t]*(?:[AaPp][Mm][ \t]*)?(?:EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC|GMT)\b|\b\d{1,2}:\d{2}(?::\d{2})?[ \t]*[AaPp][Mm]\b/g;
    while ((m = reTimeStamp.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'DATE', 88, 'timestamp', 'DATE:' + m[0].trim());
    }

    // 3F. Holidays used as dates ("on Thanksgiving", "Christmas Eve", "Nochebuena")
    const reHoliday = /\b(?:Christmas(?:[ \t]+(?:Eve|Day))?|Xmas|Thanksgiving(?:[ \t]+Day)?|Easter(?:[ \t]+Sunday)?|Good[ \t]+Friday|Halloween|New[ \t]+Year['’]?s(?:[ \t]+(?:Eve|Day))?|Independence[ \t]+Day|July[ \t]+4(?:th)?|Fourth[ \t]+of[ \t]+July|Memorial[ \t]+Day|Labor[ \t]+Day|Veterans['’]?[ \t]+Day|Valentine['’]?s(?:[ \t]+Day)?|Mother['’]?s[ \t]+Day|Father['’]?s[ \t]+Day|(?:Martin[ \t]+Luther[ \t]+King|MLK)(?:[ \t]+Jr\.?)?[ \t]+Day|Presidents['’]?[ \t]+Day|Columbus[ \t]+Day|Juneteenth|Hanukkah|Chanukah|Rosh[ \t]+Hashanah|Yom[ \t]+Kippur|Passover|Ramadan|Eid(?:[ \t]+al-[A-Za-z]+)?|Diwali|Kwanzaa|Nochebuena|Navidad|A[ñn]o[ \t]+Nuevo|D[ií]a[ \t]+de[ \t]+(?:los[ \t]+)?(?:Reyes|Muertos|Acci[oó]n[ \t]+de[ \t]+Gracias))\b/gi;
    while ((m = reHoliday.exec(text)) !== null) {
      pushSpan(m.index, m.index + m[0].length, 'DATE', 96, 'holiday-date', 'DATE:' + fold(m[0]));
    }

    // ========== PASS 4: PERSON NAMES (PATIENT, FAMILY/PROXY, CLINICIAN) ==========
    const detectedNameParts = []; // For Pass 4F co-reference propagation: { part, type, entityKey }

    function registerNameForCoref(fullNameText, type, baseKey, allowFirstCoref, allowLastCoref) {
      const words = String(fullNameText || '')
        .replace(/[,]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const entityKey = baseKey || (type + ':' + fold(fullNameText.replace(/\s+/g, ' ')));
      words.forEach((rawW, idx) => {
        // Split hyphenated parts as well so "Morales-Delgado" propagates "Morales-Delgado", "Morales", and "Delgado"
        const variants = [rawW];
        if (rawW.includes('-')) {
          rawW.split('-').forEach(sub => { if (sub.length >= 3) variants.push(sub); });
        }
        variants.forEach(w => {
          const clean = w.replace(/^[.'’-]+|[.'’-]+$/g, '');
          const f = fold(clean);
          if (clean.length < 3) return;
          if (PARTICLES_SET.has(f)) return;
          if (MEDICAL_SAFE_WORDS.has(f) || COMMON_NON_NAME_CAPS.has(f)) return;
          if (/^(?:mr|mrs|ms|miss|dr|prof|md|do|np|pa|rn|jr|sr|ii|iii|iv|aprn|crnp|pharmd|facc|facp)$/i.test(f)) return;
          const isFirstPos = idx === 0 && !fullNameText.includes(',');
          const isAmbFirst = AMBIGUOUS_FIRST_NAMES.has(f);
          if (isAmbFirst) return; // Never propagate ambiguous English/month words like "May", "Mark", "Young", "White", "Bell"
          if (isFirstPos && !allowFirstCoref) return;
          if (!isFirstPos && !allowLastCoref) return;
          detectedNameParts.push({ token: clean, foldTok: f, type, entityKey });
        });
      });
    }

    // 4A. Explicit Known Patient Names & User Custom Redact Words (Priority 95)
    const explicitPairs = [];
    extraNames.forEach(name => {
      const s = String(name || '').trim();
      if (s.length >= 3) explicitPairs.push({ raw: s, type: 'PATIENT', prio: 95 });
    });
    customRedact.forEach(word => {
      const s = String(word || '').trim();
      if (s.length >= 2) explicitPairs.push({ raw: s, type: 'CUSTOM', prio: 95 });
    });
    explicitPairs.forEach(item => {
      const entityKey = item.type + ':' + fold(item.raw);
      const toks = [item.raw];
      if (item.type === 'PATIENT') {
        item.raw.split(/[\s,.-]+/).forEach(p => {
          const pf = fold(p.trim());
          if (p.trim().length >= 3 && !MEDICAL_SAFE_WORDS.has(pf) && !AMBIGUOUS_FIRST_NAMES.has(pf) && !COMMON_NON_NAME_CAPS.has(pf)) {
            toks.push(p.trim());
          }
        });
      }
      toks.forEach(tok => {
        const re = new RegExp('(^|[^A-Za-z0-9\\u00C0-\\u024F])(' + escapeRegex(tok) + ')(?:[\'’]s)?(?=$|[^A-Za-z0-9\\u00C0-\\u024F])', 'gi');
        while ((m = re.exec(text)) !== null) {
          const sIdx = m.index + m[1].length;
          const eIdx = sIdx + m[2].length;
          // Protect eponyms on partial surname tokens
          if (tok !== item.raw && isFollowedByEponymNoun(text, eIdx)) continue;
          pushSpan(sIdx, eIdx, item.type, item.prio, 'explicit-' + item.type.toLowerCase(), entityKey);
        }
      });
    });

    // 4B. Labeled Name Fields & EMR Headers (Priority 94)
    const reLabeledPatient = /(^|[\r\n])\s*(?:Patient\s+Name|Pt\s+Name|Full\s+Name|Patient|Name)\s*:[ \t]*([^\r\n|•]+)/gim;
    while ((m = reLabeledPatient.exec(text)) !== null) {
      let val = m[2].trim();
      // Cut trailing clinical metadata on the same line (e.g. ", 78M, Bed 12" or "DOB: ..." or "Room 412")
      val = val.replace(/\s*,\s*(?:\d{1,3}\s*[MF]\b|age\b|dob\b|mrn\b|room\b|rm\b|bed\b|case\b).*$/i, '').trim();
      val = val.replace(/\s{2,}(?:DOB|MRN|Age|Sex|Room|Bed|FIN|CSN|Admit|Date).*$/i, '').trim();
      val = val.replace(/\s+(?:DOB|MRN|FIN|CSN|Room|Bed)\s*:.*$/i, '').trim();
      if (!val || /^\[\[[A-Z0-9_]+\]\]$/.test(val) || /^\[[A-Z0-9_]+\]$/.test(val)) continue;
      if (MEDICAL_SAFE_WORDS.has(fold(val))) continue;
      const valStart = m.index + m[0].indexOf(m[2]);
      const eKey = 'PATIENT:' + fold(val);
      pushSpan(valStart, valStart + val.length, 'PATIENT', 94, 'patient-labeled-line', eKey);
      registerNameForCoref(val, 'PATIENT', eKey, true, true);
    }
    // "Pt: Arthur Vance" (strictly avoid "Pt: 14.2 / INR 1.1" or clinical lowercase prose like "Pt: stable today")
    const rePtColon = new RegExp('(^|[\\r\\n])[ \\t]*Pt[ \\t]*:[ \\t]*(?![\\d.]|\\/?INR\\b)(' + CAP_TOK + '(?:[ \\t]+' + CAP_TOK + '){1,3})', 'g');
    while ((m = rePtColon.exec(text)) !== null) {
      const val = m[2].trim();
      const words = val.split(/[ \t]+/);
      if (words.some(w => MEDICAL_SAFE_WORDS.has(fold(w)) || COMMON_NON_NAME_CAPS.has(fold(w)))) continue;
      const valStart = m.index + m[0].indexOf(m[2]);
      const eKey = 'PATIENT:' + fold(val);
      pushSpan(valStart, valStart + val.length, 'PATIENT', 94, 'pt-colon-name', eKey);
      registerNameForCoref(val, 'PATIENT', eKey, true, true);
    }
    // Family / Emergency Contact / Proxy / Spouse labeled lines (also inside parentheses/pipes/bullets)
    const reProxyLabeled = /(?:^|[\r\n(|•;,])[ \t]*(?:Emergency[ \t]+Contact|Next[ \t]+of[ \t]+Kin|NOK|Health[ \t]+Care[ \t]+Proxy|HCP|POA|Spouse|Guarantor|Family[ \t]+Contact|Caregiver)[ \t]*:[ \t]*([^\r\n|•;)]+)/gim;
    while ((m = reProxyLabeled.exec(text)) !== null) {
      let val = m[1].trim().replace(/\s+(?:Phone|Tel|Cell|MRN)\s*:.*$/i, '').trim();
      if (!val || MEDICAL_SAFE_WORDS.has(fold(val))) continue;
      const rawNameMatch = val.match(/^([A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u024F'’.-]+(?:[ \t]+[A-Z\u00C0-\u00DE][A-Za-z\u00C0-\u024F'’.-]+){0,3})/);
      if (rawNameMatch) {
        const nm = rawNameMatch[1].trim();
        if (!MEDICAL_SAFE_WORDS.has(fold(nm)) && !COMMON_NON_NAME_CAPS.has(fold(nm))) {
          const valStart = m.index + m[0].indexOf(m[1]);
          const eKey = 'PERSON:' + fold(nm);
          pushSpan(valStart, valStart + nm.length, 'PERSON', 94, 'proxy-labeled', eKey);
          registerNameForCoref(nm, 'PERSON', eKey, true, true);
        }
      }
    }
    // EMR Header "LAST, FIRST [MIDDLE]" (e.g., "VANCE, ARTHUR M", "Morales-Delgado, Carmen Lucia", "McAllister, Jean-Pierre was seen...")
    const reLastCommaFirst = new RegExp(
      '(^|[\\r\\n|•])[ \\t]*([A-Z\\u00C0-\\u00DE][A-Za-z\\u00C0-\\u024F\'’-]{1,22}(?:-[A-Z\\u00C0-\\u00DE][A-Za-z\\u00C0-\\u024F\'’-]{1,22})?),[ \\t]+([A-Z\\u00C0-\\u00DE][A-Za-z\\u00C0-\\u024F\'’-]{1,20}(?:[ \\t]+[A-Z\\u00C0-\\u00DE][A-Za-z\\u00C0-\\u024F\'’.-]{0,20}){0,2})(?=[ \\t]*(?:\\r?\\n|\\||•|\\(|Age|DOB|MRN|FIN|CSN|Room|\\d|,|$|was\\b|is\\b|presented\\b|came\\b|has\\b|had\\b|reports\\b|denies\\b))',
      'gm'
    );
    while ((m = reLastCommaFirst.exec(text)) !== null) {
      const last = m[2].trim();
      const first = m[3].trim();
      const firstTok = first.split(/[ \t]+/)[0];
      const wLast = fold(last.split('-')[0]);
      const wFirst = fold(firstTok);
      if (MEDICAL_SAFE_WORDS.has(wLast) || MEDICAL_SAFE_WORDS.has(wFirst)) continue;
      if (COMMON_NON_NAME_CAPS.has(wLast) || COMMON_NON_NAME_CAPS.has(wFirst)) continue;
      if (/^(?:md|do|np|pa|rn|ph|jr|sr|ii|iii|iv|phd|facc|facp|esrd|hfref|hfpef|stemi|nstemi)$/i.test(wFirst)) continue;
      const start = m.index + m[0].indexOf(m[2]);
      const end = m.index + m[0].indexOf(m[3]) + m[3].length;
      const eKey = 'PATIENT:' + fold(first + ' ' + last);
      pushSpan(start, end, 'PATIENT', 94, 'emr-last-comma-first', eKey);
      registerNameForCoref(first + ' ' + last, 'PATIENT', eKey, true, true);
    }

    // 4C. Clinicians (Priority 92)
    // Labeled clinician signatures / attending / PCP lines
    const reClinicianLabel = /(?:^|[\r\n|•])[ \t]*(?:Electronically[ \t]+Authenticated(?:[ \t]*&amp;|[ \t]*&)?[ \t]*Locked[ \t]+by|Electronically[ \t]+Signed[ \t]+by|Signed[ \t]+by|Dictated[ \t]+by|Verified[ \t]+by|Co-?signed[ \t]+by|Author|Attending(?:[ \t]+Physician)?|Consulting(?:[ \t]+Physician)?|Referring(?:[ \t]+Physician)?|Primary[ \t]+Care(?:[ \t]+(?:Provider|Physician))?|PCP|Cardiologist|Hospitalist|Intensivist|Surgeon|Nephrologist|Neurologist)[ \t]*:[ \t]*([^\r\n|•]+)/gim;
    while ((m = reClinicianLabel.exec(text)) !== null) {
      let val = m[1].trim();
      val = val.replace(/\s+(?:on|at)\s+\d{1,2}\/.*$/i, '').replace(/\s+\d{1,2}\/\d{1,2}\/\d{2,4}.*$/, '').trim();
      if (!val || /^(?:team|self|none|pending|resident|fellow|attending)$/i.test(val)) continue;
      if (MEDICAL_SAFE_WORDS.has(fold(val)) && !/\b(?:Dr\.?|MD|DO|NP|PA|RN)\b/i.test(val)) continue;
      const valStart = m.index + m[0].indexOf(m[1]);
      const eKey = 'CLINICIAN:' + fold(val.replace(/^(?:dr\.?|doctor)\s+/i, '').replace(/,\s*(?:MD|DO|NP|PA-?C?|RN|APRN|CRNP|PharmD|FACC|FACP).*$/i, ''));
      pushSpan(valStart, valStart + val.length, 'CLINICIAN', 92, 'clinician-labeled', eKey);
      registerNameForCoref(val.replace(/^(?:dr\.?|doctor)\s+/i, '').replace(/,\s*(?:MD|DO|NP|PA-?C?|RN|APRN|CRNP).*$/i, ''), 'CLINICIAN', eKey, false, true);
    }
    // "Dr. Sarah Jenkins" / "Dr. Jenkins" / "Dr. Maria De La Cruz"
    const reDrName = new RegExp(
      '\\b(?:Dr\\.?|Doctor|Prof\\.?)[ \\t]+(' + CAP_TOK + '(?:[ \\t]+(?:de[ \\t]+la|del|de|van|von|san|st\\.?)[ \\t]+|[ \\t]+)?(?:' + CAP_TOK + ')?(?:[ \\t]+' + CAP_TOK + ')?)\\b(?:,[ \\t]*(?:MD|DO|PhD|NP|PA-?C?|RN|APRN|CRNP|PharmD|FACC|FACP))?',
      'g'
    );
    while ((m = reDrName.exec(text)) !== null) {
      let inner = m[1].trim();
      const cutDr = inner.match(/^(.*?[A-Za-z\u00C0-\u024F]{2,})\.[ \t]+\S/);
      let drEnd = m.index + m[0].length;
      if (cutDr) {
        inner = cutDr[1];
        drEnd = m.index + m[0].indexOf(m[1]) + inner.length;
        reDrName.lastIndex = drEnd;
      }
      const firstWord = fold(inner.split(/[ \t]+/)[0]);
      if (MEDICAL_SAFE_WORDS.has(firstWord) && !FIRST_NAMES.has(firstWord) && !LAST_NAMES.has(firstWord)) continue;
      const eKey = 'CLINICIAN:' + fold(inner);
      pushSpan(m.index, drEnd, 'CLINICIAN', 92, 'clinician-dr-title', eKey);
      registerNameForCoref(inner, 'CLINICIAN', eKey, false, true);
    }
    // Credential-suffixed clinician: "Sarah Jenkins, MD" / "R. Patel, NP"
    const reCredName = new RegExp(
      '\\b(' + CAP_TOK + '(?:[ \\t]+' + CAP_TOK + '){1,2}),[ \\t]*(?:MD|DO|NP|PA-?C|APRN|CRNP|CRNA|PharmD|FACC|FACP)\\b',
      'g'
    );
    while ((m = reCredName.exec(text)) !== null) {
      const inner = m[1].trim();
      const firstWord = fold(inner.split(/[ \t]+/)[0]);
      if (COMMON_NON_NAME_CAPS.has(firstWord) || MEDICAL_SAFE_WORDS.has(firstWord)) continue;
      const eKey = 'CLINICIAN:' + fold(inner);
      pushSpan(m.index, m.index + m[0].length, 'CLINICIAN', 92, 'clinician-credential', eKey);
      registerNameForCoref(inner, 'CLINICIAN', eKey, false, true);
    }

    // 4D. Honorifics, Relationship Triggers & Communication/Subject Cues (Priority 90)
    // Honorifics: Mr./Mrs./Ms./Miss/Mx./Sr./Sra. + Name (supports dual surnames & particles)
    const reHonorific = new RegExp(
      '\\b(?:Mr\\.?|Mrs\\.?|Ms\\.?|Miss|Mx\\.?|Sra?\\.)[ \\t]+(' + CAP_TOK + '(?:[ \\t]+(?:de[ \\t]+la|del|de|van|von|san|st\\.?)[ \\t]+|[ \\t]+)?(?:' + CAP_TOK + ')?(?:[ \\t]+' + CAP_TOK + ')?)\\b',
      'g'
    );
    while ((m = reHonorific.exec(text)) !== null) {
      const inner = m[1].trim();
      const words = inner.split(/[ \t]+/).filter(Boolean);
      const validWords = [];
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        const f = fold(w);
        if (PARTICLES_SET.has(f)) { validWords.push(w); continue; }
        if (i > 0 && (MEDICAL_SAFE_WORDS.has(f) || COMMON_NON_NAME_CAPS.has(f))) break;
        if (i === 0 && MEDICAL_SAFE_WORDS.has(f) && !LAST_NAMES.has(f) && !FIRST_NAMES.has(f)) break;
        validWords.push(w);
      }
      if (!validWords.length) continue;
      const cleanName = validWords.join(' ');
      if (isFollowedByEponymNoun(text, m.index + m[0].indexOf(cleanName) + cleanName.length)) continue;
      const fullEnd = m.index + m[0].indexOf(m[1]) + cleanName.length;
      const eKey = 'PATIENT:' + fold(cleanName);
      pushSpan(m.index, fullEnd, 'PATIENT', 91, 'honorific-name', eKey);
      registerNameForCoref(cleanName, 'PATIENT', eKey, true, true);
    }

    // Relationship cues (NO /i flag on CAP_TOK! Case-insensitive prefix checked in alternation)
    const REL_KW = '(?:wife|Wife|husband|Husband|spouse|Spouse|partner|Partner|fianc[eé]e?|Fianc[eé]e?|daughter|Daughter|son|Son|mother|Mother|mom|Mom|father|Father|dad|Dad|sister|Sister|brother|Brother|niece|Niece|nephew|Nephew|aunt|Aunt|uncle|Uncle|cousin|Cousin|granddaughter|Granddaughter|grandson|Grandson|grandmother|Grandmother|grandfather|Grandfather|caregiver|Caregiver|proxy|Proxy|HCP|POA|guardian|Guardian|friend|Friend|neighbor|Neighbor|roommate|Roommate|brother-in-law|sister-in-law|mother-in-law|father-in-law)';
    const reRel = new RegExp(
      '\\b' + REL_KW + '(?:,|[ \\t]+named|[ \\t]+is)?[ \\t]+(' + CAP_TOK + '(?:[ \\t]+(?:(?:de[ \\t]+la|del|de|van|von|san)[ \\t]+)?' + CAP_TOK + '){0,3})\\b',
      'g'
    );
    while ((m = reRel.exec(text)) !== null) {
      const candidate = m[1].trim();
      const words = candidate.split(/[ \t]+/).filter(Boolean);
      const valid = [];
      for (let i = 0; i < words.length; i++) {
        const f = fold(words[i]);
        if (PARTICLES_SET.has(f)) { valid.push(words[i]); continue; }
        if (MEDICAL_SAFE_WORDS.has(f) || COMMON_NON_NAME_CAPS.has(f) || NON_PERSON_DEPT_WORDS.has(f)) break;
        valid.push(words[i]);
      }
      if (!valid.length) continue;
      const nameStr = valid.join(' ');
      const f0 = fold(valid[0]);
      if (valid.length === 1 && AMBIGUOUS_FIRST_NAMES.has(f0) && !FIRST_NAMES.has(f0) && !LAST_NAMES.has(f0)) continue;
      const valStart = m.index + m[0].lastIndexOf(m[1]);
      const eKey = 'PERSON:' + fold(nameStr);
      pushSpan(valStart, valStart + nameStr.length, 'PERSON', 90, 'relationship-cue', eKey);
      registerNameForCoref(nameStr, 'PERSON', eKey, true, true);
    }

    // Communication / handoff / referral cues (case-sensitive CAP_TOK so lowercase "called rapid response" NEVER matches!)
    const COMM_VERBS = '(?:[Ss]poke[ \\t]+with|[Dd]iscussed[ \\t]+with|[Uu]pdated|[Cc]alled|[Nn]otified|[Cc]ontacted|[Aa]ccompanied[ \\t]+by|[Bb]rought[ \\t]+in[ \\t]+by|[Rr]eferred[ \\t]+by|[Ff]ollowed[ \\t]+by|[Ee]valuated[ \\t]+by|[Ss]een[ \\t]+by|[Ee]xamined[ \\t]+by|[Cc]leared[ \\t]+by|[Rr]eviewed[ \\t]+with|[Hh]anded[ \\t]+off[ \\t]+to|[Ss]igned[ \\t]+out[ \\t]+to)';
    const reCommCue = new RegExp(
      '\\b(' + COMM_VERBS + ')[ \\t]+(?:(?:his|her|their)[ \\t]+)?(?:(?:wife|husband|daughter|son|mother|father|sister|brother|friend|Dr\\.?|nurse[ \\t]+practitioner|NP|PA-C|PA|attending)[ \\t]+)?(' + CAP_TOK + '(?:[ \\t]+(?:(?:de[ \\t]+la|del|de|van|von|san)[ \\t]+)?' + CAP_TOK + '){0,3})\\b',
      'g'
    );
    while ((m = reCommCue.exec(text)) !== null) {
      const verb = m[1].toLowerCase();
      const cand = m[2].trim();
      const words = cand.split(/[ \t]+/).filter(Boolean);
      const valid = [];
      for (let i = 0; i < words.length; i++) {
        const f = fold(words[i]);
        if (NON_PERSON_DEPT_WORDS.has(f) || MEDICAL_SAFE_WORDS.has(f) || COMMON_NON_NAME_CAPS.has(f)) break;
        if (US_CITIES.has(fold(cand))) break;
        valid.push(words[i]);
      }
      if (!valid.length) continue;
      const nameStr = valid.join(' ');
      const valStart = m.index + m[0].lastIndexOf(m[2]);
      const isClinVerb = /^(?:referred|followed|evaluated|seen|examined|cleared)/.test(verb);
      const pType = isClinVerb ? 'CLINICIAN' : 'PERSON';
      const eKey = pType + ':' + fold(nameStr);
      pushSpan(valStart, valStart + nameStr.length, pType, 89, 'comm-referral-cue', eKey);
      registerNameForCoref(nameStr, pType, eKey, !isClinVerb, true);
    }

    // 4E. Multi-Token Capitalized Name Gazetteer & Narrative Subject Assembler (Priority 82–88)
    // Scan maximal capitalized sequences on the SAME line (horizontal whitespace [ \t]+ only!)
    const capSeqRe = new RegExp(
      '\\b' + CAP_TOK + '(?:[ \\t]+(?:(?:de[ \\t]+la|del|de|van[ \\t]+der|van|von|san|st\\.?)[ \\t]+)?' + CAP_TOK + '){0,3}\\b',
      'g'
    );
    while ((m = capSeqRe.exec(text)) !== null) {
      const seqStart = m.index;
      const rawSeq = m[0];
      const rawTokens = rawSeq.split(/[ \t]+/).filter(Boolean);
      if (!rawTokens.length) continue;

      // Trim leading common non-name words (e.g., "Admitted Arthur Vance" -> "Arthur Vance")
      let leadIdx = 0;
      while (leadIdx < rawTokens.length) {
        const w = rawTokens[leadIdx];
        const f = fold(w.replace(/^[.'’]+|[.'’]+$/g, ''));
        if (COMMON_NON_NAME_CAPS.has(f) || MEDICAL_SAFE_WORDS.has(f) || NON_PERSON_DEPT_WORDS.has(f)) {
          leadIdx++;
        } else {
          break;
        }
      }
      if (leadIdx >= rawTokens.length) continue;

      // Trim trailing clinical / non-name tokens
      let tailIdx = rawTokens.length;
      while (tailIdx > leadIdx) {
        const w = rawTokens[tailIdx - 1];
        const f = fold(w.replace(/^[.'’]+|[.'’]+$/g, ''));
        if (COMMON_NON_NAME_CAPS.has(f) || MEDICAL_SAFE_WORDS.has(f) || NON_PERSON_DEPT_WORDS.has(f) || PARTICLES_SET.has(f)) {
          tailIdx--;
        } else {
          break;
        }
      }
      const subTokens = rawTokens.slice(leadIdx, tailIdx);
      if (!subTokens.length) continue;

      // Locate exact start/end offsets in original text
      let localOffset = 0;
      for (let i = 0; i < leadIdx; i++) {
        localOffset = rawSeq.indexOf(rawTokens[i], localOffset) + rawTokens[i].length;
      }
      const firstTokOffset = rawSeq.indexOf(subTokens[0], localOffset);
      const start = seqStart + firstTokOffset;
      let endOffset = firstTokOffset;
      for (let i = 0; i < subTokens.length; i++) {
        endOffset = rawSeq.indexOf(subTokens[i], endOffset) + subTokens[i].length;
      }
      const end = seqStart + endOffset;
      const candidateStr = text.slice(start, end);
      const candFold = fold(candidateStr.replace(/['’]s\b/gi, ''));

      // Skip known multi-word medical eponyms & anything followed by an eponym noun ("Austin Flint murmur", "Parkinson's disease")
      if (KNOWN_EPONYM_PHRASES.has(candFold) || KNOWN_EPONYM_PHRASES.has(candFold.replace(/-/g, ' '))) continue;
      if (isFollowedByEponymNoun(text, end)) continue;
      if (US_CITIES.has(candFold)) continue;

      const fTokens = subTokens.map(t => fold(t.replace(/['’]s$/i, '').replace(/^[.'’-]+|[.'’-]+$/g, '')));
      if (fTokens.some(f => MEDICAL_SAFE_WORDS.has(f))) continue;

      const nonParticleTokens = subTokens.filter(t => !PARTICLES_SET.has(fold(t)) && t.replace(/\./g, '').length > 1);
      const firstF = fTokens[0];
      const firstHyphenParts = firstF.split('-').filter(Boolean);
      const lastRaw = subTokens[subTokens.length - 1];
      const lastF = fTokens[fTokens.length - 1];
      const lastHyphenParts = lastF.split('-').filter(Boolean);

      const firstIsUnambig = (FIRST_NAMES.has(firstF) || (firstHyphenParts.length > 1 && firstHyphenParts.every(p => FIRST_NAMES.has(p)))) && !AMBIGUOUS_FIRST_NAMES.has(firstF);
      const firstIsAny = firstIsUnambig || AMBIGUOUS_FIRST_NAMES.has(firstF);
      const lastIsKnown = LAST_NAMES.has(lastF) || lastHyphenParts.some(p => LAST_NAMES.has(p));
      const middleIsInitial = subTokens.length === 3 && /^[A-Z]\.?$/.test(subTokens[1]);
      const hasSubjectAfter = hasSubjectVerbAfter(text, end);
      const hasCtxBefore = hasPersonContextBefore(text, start);

      if (subTokens.length >= 2) {
        const secondF = fTokens[1];
        const secondIsUnambigFirst = FIRST_NAMES.has(secondF) && !AMBIGUOUS_FIRST_NAMES.has(secondF);

        const matchedMulti =
          (firstIsAny && lastIsKnown) ||
          (firstIsUnambig && isReasonableNameToken(lastRaw) && !US_STATES.has(lastF)) ||
          (firstIsUnambig && secondIsUnambigFirst && (subTokens.length === 2 || isReasonableNameToken(lastRaw))) ||
          (lastIsKnown && isReasonableNameToken(subTokens[0]) && !AMBIGUOUS_FIRST_NAMES.has(firstF) && !US_STATES.has(firstF) && subTokens[0].length >= 2 && (hasSubjectAfter || hasCtxBefore || subTokens[0].length >= 3)) ||
          (hasSubjectAfter && nonParticleTokens.length >= 2 && nonParticleTokens.every(isReasonableNameToken)) ||
          (middleIsInitial && (firstIsAny || lastIsKnown || hasSubjectAfter));

        if (matchedMulti) {
          const pType = hasCtxBefore && /\b(?:referred\s+by|followed\s+by|evaluated\s+by|seen\s+by|attending|fellow|resident|cardiologist|hospitalist|PCP|Dr)\b/i.test(text.slice(Math.max(0, start - 35), start)) ? 'CLINICIAN' : 'PATIENT';
          const eKey = pType + ':' + fold(candidateStr);
          pushSpan(start, end, pType, hasSubjectAfter || hasCtxBefore ? 89 : 85, 'gazetteer-multi-name', eKey);
          registerNameForCoref(candidateStr, pType, eKey, true, true);
          continue;
        }
      }

      // Single capitalized token checks (strictly block EPONYM_PROTECTED_SINGLES and possessive clinical words like "Addison's")
      if (subTokens.length === 1 && !COMMON_NON_NAME_CAPS.has(firstF) && !MEDICAL_SAFE_WORDS.has(firstF) && !EPONYM_PROTECTED_SINGLES.has(firstF) && !US_CITIES.has(firstF) && !US_STATES.has(firstF)) {
        const charBefore = start > 0 ? text.slice(Math.max(0, start - 3), start) : '';
        const atSentenceStart = start === 0 || /(?:^|[\r\n]|[.!?][ \t]+)$/.test(charBefore);
        const isPossessive = /^['’]s\b/i.test(text.slice(end, end + 4));
        const afterCommaAgeSex = /^[ \t]*,[ \t]*\d{1,3}[ \t]*[MF]\b/i.test(text.slice(end, end + 15));

        const lexM = getLexicon();
        const medEpo = !!(lexM && lexM.med.has(firstF)) && !hasCtxBefore && !afterCommaAgeSex;
        if (medEpo) {
          // clinical eponym used alone ("Murphy's neg", "Graves") — residual sweep decides with context
        } else if (firstIsUnambig && (hasSubjectAfter || hasCtxBefore || isPossessive || afterCommaAgeSex || (!atSentenceStart && subTokens[0].length >= 4))) {
          const eKey = 'PATIENT:' + firstF;
          pushSpan(start, end, 'PATIENT', (hasSubjectAfter || hasCtxBefore) ? 88 : 82, 'gazetteer-single-first', eKey);
          registerNameForCoref(subTokens[0], 'PATIENT', eKey, true, false);
        } else if (lastIsKnown && (hasSubjectAfter || hasCtxBefore || afterCommaAgeSex)) {
          const eKey = 'PATIENT:' + firstF;
          pushSpan(start, end, 'PATIENT', 86, 'context-single-last', eKey);
          registerNameForCoref(subTokens[0], 'PATIENT', eKey, false, true);
        }
      }
    }

    // All-caps standalone 2-3 word name line (EMR banner lines like "ARTHUR VANCE" or "CARMEN MORALES-DELGADO")
    const reAllCapsLine = /(^|[\r\n])[ \t]*([A-Z][A-Z'’-]{1,20}(?:[ \t]+[A-Z]\.?)?[ \t]+[A-Z][A-Z'’-]{1,20}(?:[ \t]+[A-Z][A-Z'’-]{1,20})?)[ \t]*(?=$|[\r\n|•])/gm;
    while ((m = reAllCapsLine.exec(text)) !== null) {
      const cand = m[2].trim();
      const words = cand.split(/[ \t]+/).filter(Boolean);
      const folds = words.map(w => fold(w));
      if (folds.some(f => MEDICAL_SAFE_WORDS.has(f) || COMMON_NON_NAME_CAPS.has(f))) continue;
      if (US_CITIES.has(fold(cand))) continue;
      const hasFirst = FIRST_NAMES.has(folds[0]) || AMBIGUOUS_FIRST_NAMES.has(folds[0]);
      const hasLast = LAST_NAMES.has(folds[folds.length - 1]) || folds[folds.length - 1].split('-').some(p => LAST_NAMES.has(p));
      if (hasFirst || hasLast) {
        const valStart = m.index + m[0].indexOf(m[2]);
        const eKey = 'PATIENT:' + fold(cand);
        pushSpan(valStart, valStart + cand.length, 'PATIENT', 91, 'allcaps-header-name', eKey);
        registerNameForCoref(cand, 'PATIENT', eKey, true, true);
      }
    }

    // 4F. Document-Level Co-Reference Propagation (Priority 86)
    // Matches Title Case, original case, AND ALL-CAPS variants of every distinctive detected name token!
    if (detectedNameParts.length) {
      const seenParts = new Map();
      detectedNameParts.forEach(item => {
        if (!seenParts.has(item.foldTok)) seenParts.set(item.foldTok, item);
      });
      seenParts.forEach(item => {
        // never propagate clinical abbreviations/terms that slipped into a name span ("repeat BMP")
        if (/^[A-Z0-9]{2,5}$/.test(item.token)) return;
        const lexG = getLexicon();
        if (lexG && lexG.med.has(item.foldTok) && !FIRST_NAMES.has(item.foldTok) && !LAST_NAMES.has(item.foldTok)) return;
        const allowLower = FIRST_NAMES.has(item.foldTok) && !LAST_NAMES.has(item.foldTok) && !AMBIGUOUS_FIRST_NAMES.has(item.foldTok) && item.token.length >= 4;
        const toTitle = w => w.split('-').map(p => p ? (p[0].toUpperCase() + p.slice(1).toLowerCase()) : '').join('-');
        const variants = [...new Set([item.token, toTitle(item.token), item.token.toUpperCase()])].map(escapeRegex);
        const flags = allowLower ? 'gi' : 'g';
        const re = new RegExp('(^|[^A-Za-z0-9\\u00C0-\\u024F])(' + variants.join('|') + ')(?:[\'’]s)?(?=$|[^A-Za-z0-9\\u00C0-\\u024F])', flags);
        while ((m = re.exec(text)) !== null) {
          const sIdx = m.index + m[1].length;
          const eIdx = sIdx + m[2].length;
          if (isFollowedByEponymNoun(text, eIdx)) continue;
          pushSpan(sIdx, eIdx, item.type, 86, 'coref-propagated', item.entityKey);
        }
      });
    }

    const firstPass = resolveSpans(candidates, text);
    if (opts.failClosed === false) return { text, spans: firstPass };
    const residual = residualSweep(text, firstPass, { allowSet: allowList, debug: opts.debug });
    const spans = resolveSpans(firstPass.concat(residual), text);
    return { text, spans };
  }

  // Words that appear in EMR headers and clinical text and must never, on their own, be read as a person
  // ("Type 1 Brugada", "Day 3", "Encounter Type: Inpatient Stay", "Chest X-Ray", "Sister-in-law").
  const NEVER_NAME = buildSet(`
    record records status start type encounter inpatient outpatient stay x-ray xray law push note notes summary course
    coordination transitional care clinic cardiology nephrology geriatrics neurology pulmonology oncology consultation consult consults
    telemetry stepdown studies chest heart failure plan assessment interval events history exam physical vitals labs imaging medications
    medication allergies portal device network synthetic adversarial redaction benchmark identifiers demographics specialist multi baseline
    pre post renal admission discharge follow-up followup follow hospital recommendations review mechanical support instructions analyte
    range normal improving improved stable chronic normalized dose route schedule continue discontinued new hold held reconciliation
    administration diagnostic results trend author department facility unit north south east west room bed floor tower wing contacts relatives
    neighbor home aide daughter son grandson granddaughter sister brother wife husband mother father in-law sister-in-law brother-in-law
    patient name dob age mrn csn fin acct address phone fax pager email
  `);
  const NAME_TYPES = /^(?:PATIENT|PERSON|CLINICIAN|NAME)$/;
  function isNeverNameSpan(sp, text) {
    if (!NAME_TYPES.test(sp.type)) return false;
    // "Day 3", "DAY 1 —", "Days 1–5": a day counter, not the surname Day
    if (/^days?$/i.test(String(sp.text).trim()) && text && /^\s*\d/.test(text.slice(sp.end, sp.end + 4))) return true;
    const parts = String(sp.text).replace(/['’]s\b/gi, '').split(/[\s\-–—\/&,().:]+/).map(fold).filter(Boolean);
    return parts.length > 0 && parts.every(w => NEVER_NAME.has(w) || /^\d+[a-z]?$/.test(w));
  }

  function resolveSpans(candidates, text) {
    candidates = candidates.filter(c => !isNeverNameSpan(c, text));
    const sorted = candidates.slice().sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const lenDiff = (b.end - b.start) - (a.end - a.start);
      if (lenDiff !== 0) return lenDiff;
      return a.start - b.start;
    });
    const kept = [];
    for (let i = 0; i < sorted.length; i++) {
      const c = sorted[i];
      let overlaps = false;
      for (let j = 0; j < kept.length; j++) {
        const k = kept[j];
        if (c.start < k.end && c.end > k.start) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) kept.push(c);
    }
    kept.sort((a, b) => a.start - b.start);
    return kept;
  }

  function yearOnlyDate(str) {
    const s = String(str || '').trim();
    if (!s) return '';
    if (/^(?:~|\d+\s*(?:mo|mos|month|months|yr|yrs|year|years|wk|wks|day|days)|prior|recent)/i.test(s)) return s;
    const m4 = s.match(/\b((?:19|20)\d{2})\b/);
    if (m4) return m4[1];
    const m2 = s.match(/^\d{1,2}\/\d{1,2}\/(\d{2})$/);
    if (m2) return (parseInt(m2[1], 10) <= 35 ? '20' : '19') + m2[1];
    return '';
  }

  function stripReplacementFor(span) {
    switch (span.type) {
      case 'PATIENT':
      case 'CUSTOM':
        return '[PATIENT]';
      case 'PERSON':
        return '[PERSON]';
      case 'CLINICIAN':
        return '[CLINICIAN]';
      case 'NAME':
        return '[NAME]';
      case 'REDACTED':
        return '[REDACTED]';
      case 'FACILITY':
        return '[FACILITY]';
      case 'MRN':
        return '[MRN]';
      case 'SSN':
        return '[SSN]';
      case 'DOB':
        return '[DOB]';
      case 'AGE':
      case 'AGE90':
        return '90+';
      case 'PHONE':
        return '[PHONE]';
      case 'EMAIL':
        return '[EMAIL]';
      case 'URL':
        return '[URL]';
      case 'IP':
        return '[IP]';
      case 'ADDRESS':
        return '[ADDRESS]';
      case 'LOCATION':
        return '[LOCATION]';
      case 'DATE': {
        const yr = yearOnlyDate(span.text);
        return yr ? yr : '[DATE]';
      }
      default:
        return '[' + span.type + ']';
    }
  }

  function summarizeCounts(counts) {
    const parts = [];
    if (counts.name) parts.push(counts.name + ' name' + (counts.name === 1 ? '' : 's'));
    if (counts.clinician) parts.push(counts.clinician + ' clinician');
    if (counts.facility) parts.push(counts.facility + ' facility');
    if (counts.id) parts.push(counts.id + ' ID' + (counts.id === 1 ? '' : 's'));
    if (counts.dob) parts.push(counts.dob + ' DOB');
    if (counts.age90) parts.push(counts.age90 + ' age 90+');
    if (counts.contact) parts.push(counts.contact + ' contact');
    if (counts.address) parts.push(counts.address + ' address/location');
    if (counts.date) parts.push(counts.date + ' date' + (counts.date === 1 ? '' : 's'));
    if (counts.other) parts.push(counts.other + ' unrecognized word' + (counts.other === 1 ? '' : 's'));
    return parts.length ? parts.join(', ') : 'No PHI detected';
  }

  function bumpCount(counts, type) {
    if (type === 'PATIENT' || type === 'PERSON' || type === 'CUSTOM' || type === 'NAME') counts.name++;
    else if (type === 'REDACTED') counts.other++;
    else if (type === 'CLINICIAN') counts.clinician++;
    else if (type === 'FACILITY') counts.facility++;
    else if (type === 'MRN' || type === 'SSN') counts.id++;
    else if (type === 'DOB') counts.dob++;
    else if (type === 'AGE' || type === 'AGE90') counts.age90++;
    else if (type === 'PHONE' || type === 'EMAIL' || type === 'URL' || type === 'IP') counts.contact++;
    else if (type === 'ADDRESS' || type === 'LOCATION') counts.address++;
    else if (type === 'DATE') counts.date++;
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function renderHighlightedHTML(text, spans) {
    if (!spans || !spans.length) return escHtml(text);
    let out = '';
    let pos = 0;
    for (let i = 0; i < spans.length; i++) {
      const sp = spans[i];
      if (sp.start > pos) out += escHtml(text.slice(pos, sp.start));
      out += '<mark class="phi-mark phi-t-' + escHtml(sp.type) + '" title="' + escHtml(sp.type + ' (' + sp.reason + ')') + '">' +
        escHtml(sp.text) + '<span class="phi-tag">' + escHtml(sp.type) + '</span></mark>';
      pos = sp.end;
    }
    if (pos < text.length) out += escHtml(text.slice(pos));
    return out;
  }

  // Parse a date-like string to ISO yyyy-mm-dd (or yyyy-mm, or yyyy) for ordering; '' if it cannot be dated.
  const MONTHS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  function parseDateLoose(str) {
    const s0 = String(str || '').trim().toLowerCase();
    const pad = (n) => String(n).padStart(2, '0');
    const yr = (y) => { y = Number(y); return y < 100 ? (y <= 40 ? 2000 + y : 1900 + y) : y; };
    let m = s0.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return m[1] + '-' + pad(m[2]) + '-' + pad(m[3]);
    m = s0.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);
    if (m) return yr(m[3]) + '-' + pad(m[1]) + '-' + pad(m[2]);
    m = s0.match(/\b(\d{1,2})\/(\d{1,2})\b/);
    if (m) return new Date().getFullYear() + '-' + pad(m[1]) + '-' + pad(m[2]);
    m = s0.match(/\b([a-z]{3,10})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);
    if (m && MONTHS_EN[m[1].slice(0, m[1] === 'sept' ? 4 : 3)] && !MONTHS_EN[m[1]]) m = null;
    if (m && (MONTHS_EN[m[1]] || MONTHS_EN[m[1].slice(0, 3)])) return (m[3] || new Date().getFullYear()) + '-' + pad(MONTHS_EN[m[1]] || MONTHS_EN[m[1].slice(0, 3)]) + '-' + pad(m[2]);
    m = s0.match(/\b(\d{1,2})(?:\s+de)?[\s-]+([a-z]{3,10})\.?(?:[\s-]+(?:de[\s]+)?(\d{2,4}))?/);
    if (m && (MONTHS_EN[m[2]] || MONTHS_EN[m[2].slice(0, 3)])) return (m[3] ? yr(m[3]) : new Date().getFullYear()) + '-' + pad(MONTHS_EN[m[2]] || MONTHS_EN[m[2].slice(0, 3)]) + '-' + pad(m[1]);
    return '';
  }

  // ---------------- Reversible Session Vault (Token Mode) ----------------
  function createVault() {
    const exactForward = new Map(); // (baseTok + '::' + originalText) -> token
    const groupForward = new Map(); // normKey -> baseTok
    const subCounters = new Map();  // baseTok -> nextSubInt
    const reverse = new Map();      // token -> originalText
    const counters = new Map();     // type -> nextInt
    const entityWords = [];         // Extra co-reference words registered explicitly

    function tokenFor(entityKey, type, originalText) {
      const normKey = entityKey || (type + ':' + fold(originalText));
      let baseTok = groupForward.get(normKey);
      if (!baseTok) {
        const nextNum = (counters.get(type) || 0) + 1;
        counters.set(type, nextNum);
        baseTok = '[[' + type + '_' + nextNum + ']]';
        groupForward.set(normKey, baseTok);
        exactForward.set(baseTok + '::' + originalText, baseTok);
        reverse.set(baseTok, originalText);
        return baseTok;
      }
      const exactKey = baseTok + '::' + originalText;
      if (exactForward.has(exactKey)) {
        return exactForward.get(exactKey);
      }
      // Same entity group, different surface variant (e.g. "Vance" for "Arthur Vance"):
      // emit linked sub-token [[PATIENT_1_1]] so AI retains co-reference & Vault restores exact text!
      const subIdx = (subCounters.get(baseTok) || 0) + 1;
      subCounters.set(baseTok, subIdx);
      const subTok = baseTok.slice(0, -2) + '_' + subIdx + ']]';
      exactForward.set(exactKey, subTok);
      reverse.set(subTok, originalText);
      return subTok;
    }

    function registerEntity(originalText, type) {
      const clean = String(originalText || '').trim();
      if (!clean) return '';
      const t = type || 'PATIENT';
      const eKey = t + ':' + fold(clean.replace(/\s+/g, ' '));
      entityWords.push(clean);
      return tokenFor(eKey, t, clean);
    }

    function process(rawText, opts) {
      const o = opts || {};
      const mode = o.mode === 'pseudonymize' ? 'pseudonymize' : 'strip';
      const mergedExtra = []
        .concat(entityWords)
        .concat(Array.isArray(o.extraNames) ? o.extraNames : (o.extraNames ? [o.extraNames] : []));
      const { text, spans } = scan(rawText, {
        extraNames: mergedExtra,
        customRedact: o.customRedact,
        allowList: o.allowList
      });
      const counts = { name: 0, clinician: 0, facility: 0, id: 0, dob: 0, age90: 0, contact: 0, address: 0, date: 0, other: 0 };

      if (!spans.length) {
        return {
          cleaned: text,
          spans: [],
          counts,
          totalRedacted: 0,
          summary: 'No PHI detected',
          htmlHighlights: escHtml(text)
        };
      }

      // HIPAA Safe Harbor: dates more specific than a year never leave the device, but the AI still needs
      // their order. In BOTH modes dates become [[DATE_n]] tokens numbered chronologically (DATE_1 = earliest),
      // the same calendar day always gets the same number, and the exact date can be put back locally.
      const dateTokens = o.dateTokens !== false;
      const dateSpans = spans.filter(sp => sp.type === 'DATE');
      if (dateTokens && dateSpans.length) {
        const keyed = dateSpans.map(sp => ({ sp, iso: parseDateLoose(sp.text) }));
        keyed.forEach(k => { if (k.iso) k.sp.entityKey = 'DATE:' + k.iso; });
        keyed.slice().sort((a, b) => (a.iso || '9999') < (b.iso || '9999') ? -1 : (a.iso || '9999') > (b.iso || '9999') ? 1 : 0)
          .forEach(k => { tokenFor(k.sp.entityKey, 'DATE', k.sp.text); });
      }
      let out = '';
      let pos = 0;
      for (let i = 0; i < spans.length; i++) {
        const sp = spans[i];
        if (sp.start > pos) out += text.slice(pos, sp.start);
        bumpCount(counts, sp.type);
        if (mode === 'pseudonymize' || (dateTokens && sp.type === 'DATE')) {
          const tok = tokenFor(sp.entityKey, sp.type, sp.text);
          out += tok;
        } else {
          out += stripReplacementFor(sp);
        }
        pos = sp.end;
      }
      if (pos < text.length) out += text.slice(pos);

      const totalRedacted = spans.length;
      return {
        cleaned: out,
        spans,
        counts,
        totalRedacted,
        summary: summarizeCounts(counts),
        htmlHighlights: renderHighlightedHTML(text, spans)
      };
    }

    // types: optional list (e.g. ['DATE']) — only those tokens are put back; others are left as tokens
    function restoreText(str, types) {
      if (typeof str !== 'string') return str;
      if (!reverse.size || str.indexOf('[[') === -1) return str;
      return str.replace(/\[\[\s*([A-Z0-9_]+)\s*\]\]/g, function (m, inner) {
        const norm = '[[' + inner + ']]';
        if (types && types.indexOf(inner.split('_')[0]) === -1) return m;
        return reverse.has(norm) ? reverse.get(norm) : m;
      });
    }

    function restoreObject(val, types) {
      if (typeof val === 'string') return restoreText(val, types);
      if (Array.isArray(val)) return val.map(v => restoreObject(v, types));
      if (val && typeof val === 'object') {
        const out = {};
        const keys = Object.keys(val);
        for (let i = 0; i < keys.length; i++) {
          out[keys[i]] = restoreObject(val[keys[i]], types);
        }
        return out;
      }
      return val;
    }

    return {
      registerEntity,
      process,
      restoreText,
      restoreObject,
      size: function () { return reverse.size; }
    };
  }

  function scrub(rawText, opts) {
    return createVault().process(rawText, opts || {});
  }

  return {
    version: '2.2.0-failclosed',
    parseDateLoose,
    normalize: normalizeGlued,
    // May this word go on the Always-Keep list? Never for anything name-, place- or number-like, so a wrong
    // AI suggestion can never switch off redaction of an identifier.
    isSafeToKeep: function (w) {
      const raw = String(w || '').trim();
      if (raw.length < 3 || /\d/.test(raw) || /\s/.test(raw)) return false;
      const f = fold(raw).replace(/['’]s$/, '');
      if (isNameWord(f) || US_CITIES.has(f) || US_STATES.has(f)) return false;
      const lex = getLexicon(); if (!lex) return false;
      if (/^[A-Z]/.test(raw) && lex.enx.has(f)) return false;            // modern proper nouns (cities, brands)
      if (lexHasWithStems(lex.med, f) || lexHasWithStems(lex.en, f) || MEDICAL_SAFE_WORDS.has(f)) return true;
      return /^[a-z]/.test(raw) || medMorphKnown(lex, f);                // lowercase clinical words, medical morphology
    },
    isSafeWord: function (w) {
      const lex = getLexicon(); if (!lex) return false;
      const f = fold(String(w || '')).replace(/['’]s$/, '');
      return lexHasWithStems(lex.en, f) || lexHasWithStems(lex.med, f) || MEDICAL_SAFE_WORDS.has(f);
    },
    scan,
    setLexicon,
    isReady,
    createVault,
    scrub,
    yearOnlyDate,
    renderHighlightedHTML
  };
});

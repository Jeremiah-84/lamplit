"""약봉투 읽어주기(assets/read.js)의 쉬운 말 자료. build.py 가 assets/easy.json 으로 씀.

use: 성분 id → 무엇에 쓰는 약인지 + 먹을 때 한 가지 (자주 쓰는 먹는 약 320개)
cls: 식약처 분류 → 쉬운 말 (위에 없는 약에 씀)
sym: 이상반응 묶음 id → 쉬운 말 (허가사항에서 비교적 자주 적힌 것 최대 6개를 보여 줌)
danger: 드물지만 바로 병원에 가야 하는 것 [[묶음 id], 문장, 119 여부]
감수: 신경과 전문의. 고친 뒤 python3 tools/build.py
"""
import json
G = {}  # phrase -> ids
def g(phrase, ids, tip=None):
    for i in ids.split(','):
        i=i.strip()
        if i: G[i]={'use':phrase, **({'tip':tip} if tip else {})}
CCB='amlodipine,s-amlodipine,nifedipine,felodipine,lercanidipine,cilnidipine,benidipine'
g('혈압을 낮추는 약 (혈관을 넓혀 줘요)', CCB)
g('혈압을 낮추고 맥박을 고르게 하는 약', 'diltiazem,verapamil')
g('혈압을 낮추는 약 (콩팥과 심장도 보호해요)', 'losartan,valsartan,telmisartan,olmesartan,candesartan,irbesartan,fimasartan,azilsartan,eprosartan,ramipril,perindopril,enalapril,lisinopril')
g('소변으로 물과 소금을 빼서 혈압을 낮추는 약', 'hydrochlorothiazide,chlorthalidone,indapamide')
g('소변을 많이 나오게 해서 몸의 붓기를 빼는 약 (이뇨제)', 'furosemide,torsemide')
g('소변으로 물을 빼고 심장을 돕는 약 (이뇨제)', 'spironolactone')
g('심장 박동을 천천히, 고르게 해서 혈압과 심장 부담을 줄이는 약', 'bisoprolol,carvedilol,nebivolol,atenolol,metoprolol')
g('심장 박동을 천천히 하는 약 (떨림·두근거림·편두통 예방에도 써요)', 'propranolol')
g('혈압을 낮추고 소변 줄기를 편하게 하는 약', 'doxazosin,terazosin')
g('심장이 약해진 것(심부전)을 돕는 약', 'sacubitril,ivabradine,digoxin')
g('가슴 통증(협심증)을 막는 약 (심장 혈관을 넓혀 줘요)', 'isosorbide mononitrate,isosorbide dinitrate,nicorandil,trimetazidine,molsidomine')
g('맥박을 고르게 하는 약 (부정맥 약)', 'amiodarone,flecainide,propafenone,dronedarone')
g('콜레스테롤을 낮추는 약 (고지혈증 약)', 'atorvastatin,rosuvastatin,pitavastatin,simvastatin,pravastatin,fluvastatin,ezetimibe')
g('중성지방을 낮추는 약 (고지혈증 약)', 'fenofibrate,omega-3')
g('혈당을 낮추는 약 (당뇨병 약)', 'metformin', '보통 식사와 함께 또는 식사 바로 뒤에 먹어요.')
g('혈당을 낮추는 약 (당뇨병 약)', 'glimepiride,gliclazide,glipizide,repaglinide,mitiglinide', '식사를 거르면 혈당이 너무 떨어질 수 있어요.')
g('혈당을 낮추는 약 (당뇨병 약)', 'sitagliptin,linagliptin,gemigliptin,vildagliptin,saxagliptin,alogliptin,teneligliptin,evogliptin,anagliptin,pioglitazone,lobeglitazone')
g('혈당을 소변으로 내보내 낮추는 약 (당뇨병 약)', 'dapagliflozin,empagliflozin,enavogliflozin', '물을 충분히 마시고, 소변 볼 때 따갑거나 가려우면 알리세요.')
g('밥 먹은 뒤 혈당이 오르는 것을 줄이는 약 (당뇨병 약)', 'acarbose,voglibose', '보통 식사 바로 전에 먹어요.')
g('피가 굳지 않게 해서 뇌경색·심근경색을 막는 약 (항혈소판제)', 'aspirin,clopidogrel,prasugrel,ticagrelor,cilostazol,sarpogrelate', '이를 뽑거나 내시경·수술 전에는 이 약을 먹는다고 꼭 알리세요.')
g('손발 혈액순환을 돕는 약', 'beraprost,limaprost')
g('피가 굳는 것을 막는 약 (항응고제)', 'warfarin', '정해진 날 피검사를 받고, 다른 약이나 영양제를 시작할 때 꼭 알리세요.')
g('피가 굳는 것을 막는 약 (항응고제)', 'apixaban,rivaroxaban,edoxaban,dabigatran', '이를 뽑거나 수술·내시경 전에는 이 약을 먹는다고 꼭 알리세요.')
g('요산을 낮춰 통풍을 막는 약', 'allopurinol,febuxostat,benzbromarone')
g('통풍 발작 때 염증을 가라앉히는 약', 'colchicine')
g('갑상선 호르몬을 채워 주는 약', 'levothyroxine', '보통 아침 빈속에 물과 함께 먹어요.')
g('갑상선 호르몬이 너무 많은 것(항진증)을 줄이는 약', 'methimazole,propylthiouracil')
g('위산을 줄여 속쓰림·위궤양을 치료하는 약 (위장약)', 'esomeprazole,omeprazole,lansoprazole,dexlansoprazole,pantoprazole,rabeprazole,ilaprazole,tegoprazan,fexuprazan,famotidine,nizatidine,lafutidine')
g('위 점막을 보호하는 약 (위장약)', 'rebamipide,sucralfate')
g('위장 움직임을 도와 더부룩함·메스꺼움을 줄이는 약 (소화제)', 'mosapride,itopride,domperidone,metoclopramide,levosulpiride')
g('장의 움직임을 고르게 해 배 아픔·더부룩함을 줄이는 약', 'trimebutine,pinaverium')
g('담즙 흐름을 돕고 간을 보호하는 약', 'ursodeoxycholic acid')
g('변을 부드럽게 하는 약 (변비약)', 'magnesium oxide,lactulose,bisacodyl')
g('설사를 멈추는 약', 'loperamide')
g('장의 염증(궤양성 대장염 등)을 가라앉히는 약', 'mesalazine')
g('메스꺼움·구토를 막는 약', 'ondansetron')
g('통증과 염증을 줄이는 약 (소염진통제)', 'celecoxib,aceclofenac,ibuprofen,dexibuprofen,naproxen,meloxicam,diclofenac,loxoprofen,etodolac,zaltoprofen,pelubiprofen,talniflumate,polmacoxib', '속쓰림을 줄이려면 보통 식사 뒤에 먹어요.')
g('열을 내리고 통증을 줄이는 약 (해열진통제)', 'acetaminophen', '감기약 등 다른 약에도 같은 성분이 들어 있을 수 있어 겹치지 않게 하세요.')
g('강한 통증을 줄이는 진통제', 'tramadol,oxycodone,tapentadol', '졸릴 수 있어요. 술과 함께 먹지 마세요.')
g('기침을 멎게 하는 약', 'codeine,dextromethorphan,levodropropizine,benproperine')
g('신경 통증(저림·화끈거림)을 줄이는 약', 'pregabalin,mirogabalin', '어지럽거나 졸릴 수 있어요.')
g('신경 통증을 줄이고 발작(경련)을 막는 약', 'gabapentin', '어지럽거나 졸릴 수 있어요.')
g('우울·불안을 줄이고 신경 통증에도 쓰는 약', 'duloxetine')
g('뭉친 근육을 풀어 주는 약 (근육 이완제)', 'eperisone,tizanidine,baclofen,afloqualone,chlorzoxazone,methocarbamol', '졸릴 수 있어요.')
g('소변 줄기를 편하게 하는 약 (전립선 약)', 'tamsulosin,silodosin,alfuzosin,naftopidil', '처음 먹을 때 일어서면서 어지러울 수 있어요.')
g('커진 전립선을 줄이는 약', 'finasteride,dutasteride')
g('소변이 자주·급하게 마려운 것(과민 방광)을 줄이는 약', 'solifenacin,mirabegron,tolterodine,fesoterodine,propiverine,imidafenacin')
g('밤에 소변 보는 횟수를 줄이는 약', 'desmopressin')
g('발기부전·전립선 증상에 쓰는 약', 'tadalafil,sildenafil')
g('뼈가 약해지는 것(골다공증)을 막는 약', 'alendronate,risedronate,ibandronate', '아침 빈속에 물 한 컵과 먹고, 30분 동안 눕지 마세요.')
g('뼈가 약해지는 것(골다공증)을 막는 약', 'raloxifene,bazedoxifene')
g('비타민 D 약 (뼈 건강)', 'calcitriol,alfacalcidol,cholecalciferol')
g('우울·불안을 줄이는 약 (항우울제)', 'escitalopram,sertraline,paroxetine,fluoxetine,venlafaxine,desvenlafaxine,vortioxetine,bupropion,agomelatine', '좋아지는 데 보통 2주 이상 걸려요.')
g('우울을 줄이고 잠을 돕는 약', 'mirtazapine,trazodone', '졸릴 수 있어요.')
g('우울·통증·두통 예방에 쓰는 약', 'amitriptyline,nortriptyline', '졸리거나 입이 마를 수 있어요.')
g('생각·기분을 안정시키는 약 (조현병·조울병·불면 등에 써요)', 'quetiapine,aripiprazole,olanzapine,risperidone,paliperidone,haloperidol')
g('기분이 크게 오르내리는 것을 막는 약', 'lithium', '정해진 날 피검사를 받으세요.')
g('잠을 들게 하는 약 (수면제)', 'zolpidem,triazolam,flurazepam', '먹고 바로 누우세요. 술과 함께 먹지 마세요.')
g('불안을 줄이고 마음을 가라앉히는 약 (안정제)', 'alprazolam,lorazepam,diazepam,etizolam,bromazepam', '졸릴 수 있어요. 술과 함께 먹지 마세요.')
g('불안을 줄이고 발작(경련)을 막는 약', 'clonazepam', '졸릴 수 있어요. 술과 함께 먹지 마세요.')
g('집중력을 돕는 약 (ADHD 약)', 'methylphenidate,atomoxetine')
g('기억력이 떨어지는 것(치매)을 늦추는 약', 'donepezil,rivastigmine,galantamine,memantine')
g('기억력 저하에 쓰는 뇌 영양 약', 'choline alfoscerate')
g('파킨슨병의 떨림·굳음을 줄이는 약', 'levodopa,rasagiline')
g('파킨슨병·하지불안 증후군에 쓰는 약', 'pramipexole,ropinirole', '갑자기 졸음이 올 수 있어 운전에 조심하세요.')
g('발작(경련·뇌전증)을 막는 약', 'levetiracetam,valproate,carbamazepine,oxcarbazepine,lamotrigine,phenytoin,lacosamide,zonisamide', '마음대로 끊으면 발작이 생길 수 있어요.')
g('발작을 막고 편두통을 예방하는 약', 'topiramate', '마음대로 끊으면 발작이 생길 수 있어요.')
g('편두통이 시작될 때 먹는 약', 'sumatriptan,zolmitriptan')
g('어지럼증·편두통 예방에 쓰는 약', 'flunarizine', '졸릴 수 있어요.')
g('어지럼증(빙빙 도는 느낌)을 줄이는 약', 'betahistine')
g('혈액순환을 돕는 은행잎 약', 'ginkgo biloba')
g('천식·알레르기 비염을 다스리는 약', 'montelukast,pranlukast')
g('기관지를 넓혀 숨쉬기 편하게 하는 약', 'theophylline,doxofylline')
g('콧물·재채기·가려움을 줄이는 알레르기 약 (항히스타민제)', 'levocetirizine,cetirizine,fexofenadine,bepotastine,ebastine,olopatadine,loratadine,desloratadine,ketotifen')
g('콧물·가려움을 줄이는 알레르기 약 (항히스타민제)', 'chlorpheniramine,hydroxyzine', '졸릴 수 있어요.')
g('코막힘을 풀어 주는 약', 'pseudoephedrine')
g('가래를 묽게 해서 잘 나오게 하는 약', 'ambroxol,acetylcysteine,erdosteine,carbocisteine,bromhexine')
g('염증·면역 반응을 강하게 줄이는 약 (스테로이드)', 'prednisolone,methylprednisolone,dexamethasone,deflazacort,hydrocortisone', '마음대로 끊지 말고 정해진 대로 줄여야 해요.')
AB='세균 감염을 치료하는 약 (항생제)'
g(AB, 'cefaclor,cefuroxime,cefixime,cefpodoxime,cefditoren,cefadroxil,cefalexin,clarithromycin,azithromycin,roxithromycin,ciprofloxacin,levofloxacin,moxifloxacin,ofloxacin,doxycycline,minocycline,metronidazole,sulfamethoxazole,fosfomycin,nitrofurantoin,amoxicillin/clavulanate', '좋아져도 정해진 날까지 다 먹어요.')
g('곰팡이(무좀·칸디다 등) 감염을 치료하는 약', 'fluconazole,itraconazole,terbinafine')
g('바이러스(대상포진·헤르페스 등)를 치료하는 약', 'acyclovir,valaciclovir,famciclovir')
g('독감을 치료하는 약', 'oseltamivir')
g('B형 간염 바이러스를 억제하는 약', 'entecavir,tenofovir', '마음대로 끊으면 간염이 심해질 수 있어요.')
g('심한 여드름을 치료하는 약', 'isotretinoin', '임신 중이거나 임신 계획이 있으면 먹으면 안 돼요.')
g('면역을 조절해 관절염·자가면역질환을 다스리는 약', 'methotrexate,hydroxychloroquine,sulfasalazine,leflunomide,tofacitinib')
g('면역을 눌러 장기 이식·자가면역질환을 다스리는 약', 'tacrolimus,cyclosporine,mycophenolate,azathioprine', '정해진 날 피검사를 받으세요.')
g('빈혈에 쓰는 철분 약', 'ferrous sulfate')
g('엽산 (비타민 B의 하나)', 'folic acid')
g('칼륨을 보충하는 약', 'potassium chloride')
g('칼슘 보충·위산 중화에 쓰는 약', 'calcium carbonate')
g('콩팥병에서 인을 낮추는 약', 'sevelamer')
g('콩팥병에서 몸속 노폐물을 흡착해 빼는 약', 'spherical carbon', '다른 약과 시간 간격을 두고 먹어요.')
g('여성 호르몬 약', 'estradiol,progesterone,medroxyprogesterone,tibolone,dienogest')
g('유방암 재발을 막는 호르몬 약', 'tamoxifen,anastrozole,letrozole')
g('전립선암 호르몬 약', 'bicalutamide')
g('식욕을 돋우는 약', 'megestrol')
g('금연을 돕는 약', 'varenicline')
g('체중 조절에 쓰는 약', 'orlistat,phentermine')

CLS = {
 '혈압강하제':'혈압을 낮추는 약','혈관확장제':'혈관을 넓히는 약','이뇨제':'소변을 많이 나오게 하는 약 (이뇨제)','부정맥용제':'맥박을 고르게 하는 약','강심제':'심장을 돕는 약',
 '동맥경화용제':'혈관 건강(콜레스테롤 등)에 쓰는 약','당뇨병용제':'혈당을 낮추는 약 (당뇨병 약)','혈액응고저지제':'피가 굳는 것을 막는 약','지혈제':'피를 멎게 하는 약',
 '통풍치료제':'통풍에 쓰는 약','갑상선, 부갑상선호르몬제':'갑상선 호르몬 약','소화성궤양용제':'위산·위궤양에 쓰는 위장약','제산제':'위산을 중화하는 약','건위소화제':'소화를 돕는 약',
 '정장제':'장을 편하게 하는 약 (정장제)','하제, 완장제':'변비약','최토제, 진토제':'메스꺼움·구토를 막는 약','진경제':'배가 뒤틀리듯 아픈 것을 줄이는 약','이담제':'담즙 흐름을 돕는 약','간장질환용제':'간 질환에 쓰는 약',
 '해열.진통.소염제':'열을 내리고 통증·염증을 줄이는 약','합성마약':'강한 진통제 (마약성)','아편알카로이드계 제제':'강한 진통·기침약 (마약성)','골격근이완제':'근육을 풀어 주는 약',
 '정신신경용제':'마음·신경을 안정시키는 약','최면진정제':'잠을 돕는 약 (수면제·진정제)','항전간제':'발작(경련)을 막는 약','진훈제':'어지럼증에 쓰는 약','각성제,흥분제':'정신을 맑게 하는 약',
 '항히스타민제':'알레르기 약 (콧물·가려움)','기타의 알레르기용약':'알레르기에 쓰는 약','진해거담제':'기침·가래약','부신호르몬제':'스테로이드 (염증·면역을 줄이는 약)',
 '주로 그람양성, 음성균에 작용하는 것':'세균 감염을 치료하는 약 (항생제)','주로 그람양성균에 작용하는 것':'세균 감염을 치료하는 약 (항생제)','주로 그람음성균에 작용하는 것':'세균 감염을 치료하는 약 (항생제)',
 '주로 그람양성균, 리케치아, 비루스에 작용하는 것':'세균 감염을 치료하는 약 (항생제)','주로 그람양성, 음성균, 리케치아, 비루스에 작용하는 것':'세균 감염을 치료하는 약 (항생제)','기타의 항생물질제제(복합항생물질제제를 포함)':'세균 감염을 치료하는 약 (항생제)',
 '설화제':'세균 감염을 치료하는 약','후란계 제제':'세균 감염을 치료하는 약','항결핵제':'결핵약','주로 항산성균에 작용하는 것':'결핵 등 감염에 쓰는 약','주로 곰팡이, 원충에 작용하는 것':'곰팡이 감염에 쓰는 약',
 '항원충제':'기생충·원충 감염에 쓰는 약','구충제':'구충제 (기생충 약)','요로소독제':'요로 감염에 쓰는 약','항악성종양제':'암 치료에 쓰는 약','주로 악성종양에 작용하는 것':'암 치료에 쓰는 약','기타의 종양치료제':'암 치료에 쓰는 약',
 '자격요법제(비특이성면역억제제를 포함)':'면역을 조절하는 약','무기질제제':'미네랄 보충제 (철분 등)','칼슘제':'칼슘 보충제','비타민 A 및 D제':'비타민 A·D 약','비타민 B1제':'비타민 B1 약','비타민 B제(비타민 B1을 제외)':'비타민 B 약',
 '비타민 E 및 K제':'비타민 E·K 약','비타민제':'비타민 약','기타의 비타민제':'비타민 약','난포호르몬제 및 황체호르몬제':'여성 호르몬 약','남성호르몬제':'남성 호르몬 약','피임제':'피임약','뇌하수체호르몬제':'호르몬 약',
 '혈관보강제':'혈관을 튼튼하게 하는 약','치질용제':'치질약','기타의 비뇨생식기관 및 항문용약':'소변·전립선·생식기에 쓰는 약','비뇨생식기관용제(성병예방제포함)':'소변·생식기에 쓰는 약',
 '자율신경제':'자율신경에 작용하는 약','기타의 중추신경용약':'뇌·신경에 쓰는 약','기타의 말초신경용약':'신경에 쓰는 약','기타의 순환계용약':'심장·혈관에 쓰는 약','기타의 소화기관용약':'위장에 쓰는 약',
 '기타의 호흡기관용약':'호흡기(기침·코)에 쓰는 약','기타의 혈액 및 체액용약':'혈액·혈액순환에 쓰는 약','따로 분류되지 않는 대사성 의약품':'몸의 대사에 작용하는 약',
}
SYM = {  # 앞에 있을수록 먼저 보여 줌 (허가사항에서 같은 빈도로 적힌 것끼리)
 'dizziness':'어지러움','somnolence':'졸음','nausea':'메스꺼움','dyspepsia':'속쓰림·배 아픔','headache':'두통','edema':'발·다리가 붓는 것',
 'rash':'피부 발진·가려움','diarrhea':'설사','constipation':'변비','flushing':'얼굴이 붉어지고 화끈거리는 것','cough':'마른기침','dry_mouth':'입 마름',
 'fatigue':'피곤함','myalgia':'근육통이나 쥐가 나는 것','insomnia':'잠이 잘 안 오는 것','hypotension':'일어설 때 핑 도는 것','palpitation':'가슴 두근거림',
 'hypoglycemia':'저혈당','weight_gain':'몸무게가 느는 것','urinary':'소변 보기 불편함','uti':'소변볼 때 따가움','arthralgia':'관절 통증','vision':'눈이 침침한 것',
 'neuropathy':'손발 저림','tinnitus':'귀울림','mood':'기분 변화','bradycardia':'맥이 느려지는 것','sexual':'성기능 변화','hair':'머리카락 빠짐',
}
# 드물지만 바로 병원 (순서 = 먼저 보여 줄 것)
DANGER = [  # 약마다 다른 것을 먼저, 알레르기는 한 줄로. 최대 3줄
 [['gi_bleed','bleeding'],'검은 변을 보거나 피를 토할 때, 피가 잘 멈추지 않을 때', False],
 [['ck'],'근육이 심하게 아프고 소변이 콜라색일 때', False],
 [['hepatitis','cholestasis'],'눈 흰자나 피부가 노래지거나 소변이 진한 갈색일 때', False],
 [['angioedema','sjs'],'입술·눈·혀가 붓거나 숨쉬기 힘들 때, 열과 함께 물집·발진이 번질 때', True],
]
EASY = {"v": "2026-12-20", "use": G, "cls": CLS, "sym": SYM, "danger": DANGER}

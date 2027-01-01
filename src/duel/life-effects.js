// Signed LP estimates, relative to the controller. These are forecasts for
// ranking legal offers only. No hidden cards or future random results are read.
const policies={
  'Abaki':'both','Greed':'draw','Chain Burst':'trap','Destruction of Destiny':'mill',
  'X-Saber Pashuul':'standby','Supremacy Berry':'relative','The Paths of Destiny':'coins'
};
export function lifeProfile(card,resolution){
  if(Object.hasOwn(policies,card.name))return {intent:'life',policy:policies[card.name]};
  const changes=[...resolution.matchAll(/\b(inflict|takes?|gains?) (\d+) (damage|LP|Life Points)\b/gi)];
  if(!changes.length)return null;
  if(changes.length!==1||/\b(if|when|each time|then|either|instead|for each)\b/i.test(resolution))return {intent:'life',policy:'conditional'};
  const [,verb,n,unit]=changes[0],amount=Number(n);
  const both=/both players|each player/i.test(resolution);
  const opponent=/your opponent (?:takes|gains)|inflict .*to your opponent/i.test(resolution);
  if(/^damage$/i.test(unit)){
    if(both)return {intent:'life',policy:'both',amount};
    if(opponent)return {intent:'burn',amount};
    return {intent:'life',policy:/^take$/i.test(verb)||/to yourself/i.test(resolution)?'self':'conditional',amount};
  }
  if(!/^gain/i.test(verb))return null;
  return both||opponent?{intent:'life',policy:both?'sharedHeal':'foeHeal',amount}:{intent:'heal',amount};
}

export function lifeOutcome(profile,{lp,foeLP,recipient,draws=0,milled,defense=true,negated=false,cost=0}){
  let self=0,foe=0,risk=0;
  const n=profile.amount||500;
  if(!negated)switch(profile.policy){
    case 'both':self=foe=-n;break;
    case 'self':self=-n;break;
    case 'relative':self=lp<foeLP?2000:lp>foeLP?-1000:0;break;
    case 'coins':risk=2000;break; // independent fair tosses, expectation zero
    case 'standby':if(defense)self=-1000;break;
    case 'mill':if(milled===undefined)risk=3000;else self=-1000*milled;break;
    case 'trap':case 'draw':{
      const damage=profile.policy==='trap'?1000:500*draws;
      if(recipient==='self')self=-damage;
      if(recipient==='foe')foe=-damage;
      break;
    }
    case 'foeHeal':foe=n;break;
    case 'sharedHeal':self=foe=n;break;
  }
  return {self:self-cost,foe,risk};
}

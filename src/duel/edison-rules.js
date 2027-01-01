// Adapt only the verified Project Ignis revision in this repository. Never
// modify the cached Lab scripts. Fail loudly if an upstream script changes.
const packs=new WeakMap();
export function edisonScripts(base){
  if(packs.has(base))return packs.get(base);
  const scripts={...base};
  function edit(code,...changes){
    const name=typeof code==='number'?'c'+code+'.lua':code;
    let value=scripts[name];
    for(const [pattern,replacement] of changes){
      const next=value?.replace(pattern,replacement);
      if(!value||next===value)throw Error('Review Edison adaptation for '+name);
      value=next;
    }
    scripts[name]=value;
  }
  const noHardLimit=['e1:SetCountLimit(1,id)',''];
  edit(26202165,noHardLimit, [/\t\tlocal tc=g:GetFirst\(\)[\s\S]*/, '\tend\nend\n']);
  edit(7391448,['aux.FilterBoolFunctionEx(Card.IsAttribute,ATTRIBUTE_EARTH)','nil']);
  edit(50321796,noHardLimit,[/tp,0,LOCATION_ONFIELD/g,'tp,LOCATION_ONFIELD,LOCATION_ONFIELD']);
  edit(87910978,[' and c:IsSummonableCard()','']);
  edit(14878871,noHardLimit,[/\t\t--Negate its effects[\s\S]*?tc:RegisterEffect\(e2\)/,'']);
  edit(88264978,['e1:SetCountLimit(1,id,EFFECT_COUNT_CODE_OATH)',''],['e2:SetCountLimit(1,{id,1})','e2:SetCountLimit(1)']);
  for(const id of [12538374,95727991])edit(id,['e1:SetCountLimit(1)','']);
  edit(16226786,[' and not c:IsCode(id)',''],['and s.thfilter(chkc)','and chkc~=e:GetHandler() and s.thfilter(chkc)'],['s.thfilter,tp,LOCATION_GRAVE,0,1,1,nil','s.thfilter,tp,LOCATION_GRAVE,0,1,1,e:GetHandler()']);
  // Keeping the protection parameter independent preserves the battle-only
  // and general Union replacement distinctions on individual cards.
  edit('proc_union.lua',['if oldprotect == nil then oldprotect = oldequip end','if oldprotect == nil then oldprotect = oldequip end\n\toldequip=true']);
  // A chained Book of Moon stops the ATK change, but the monster
  // is still present for the Rose Token portion of Black Garden.
  edit(71645242,['if #g==0 then return end\n\tlocal change=false',`local change=eg:IsExists(function(c)
    return c:IsLocation(LOCATION_MZONE) and c:IsFacedown() and c:IsRelateToEffect(e)
  end,1,nil)`]);
  edit(21502796,['e1:SetTarget(s.target)','e1:SetProperty(EFFECT_FLAG_CARD_TARGET)\n\te1:SetTarget(s.target)'],
    [/function s.target[\s\S]*/, `function s.target(e,tp,eg,ep,ev,re,r,rp,chk,chkc)
  if chkc then return chkc:IsOnField() end
  if chk==0 then return true end
  if Duel.IsExistingTarget(aux.TRUE,tp,LOCATION_ONFIELD,LOCATION_ONFIELD,1,nil) and Duel.SelectYesNo(tp,aux.Stringid(id,1)) then
    Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_DESTROY)
    local g=Duel.SelectTarget(tp,aux.TRUE,tp,LOCATION_ONFIELD,LOCATION_ONFIELD,1,1,nil)
    Duel.SetOperationInfo(0,CATEGORY_DESTROY,g,1,0,0)
  end
  Duel.SetOperationInfo(0,CATEGORY_DECKDES,nil,0,tp,3)
end
function s.operation(e,tp,eg,ep,ev,re,r,rp)
  local tc=Duel.GetFirstTarget()
  if tc and tc:IsRelateToEffect(e) then
    Duel.Destroy(tc,REASON_EFFECT)
    Duel.BreakEffect()
  end
  Duel.DiscardDeck(tp,3,REASON_EFFECT)
end`]);
  // Reuse the native material selector and the original second-Standby
  // counter. Select and send materials when the Spell resolves.
  edit(77565204,[/c:RegisterEffect\(e1\)\s*--Turn 1[\s\S]*?--Turn 2/,`e1:SetCategory(CATEGORY_TOGRAVE)
  e1:SetTarget(s.tgtg)
  e1:SetOperation(s.tgop)
  c:RegisterEffect(e1)
  --Turn 2`],['e3:SetLabelObject(e2)','e3:SetLabelObject(e1)'],
    ['if chk==0 then return true end\n\tDuel.SetPossibleOperationInfo',`if chk==0 then
    local mg=Duel.GetMatchingGroup(s.filter1,tp,LOCATION_DECK,0,nil,e)
    return Duel.IsExistingMatchingCard(s.filter2,tp,LOCATION_EXTRA,0,1,nil,mg,e,tp)
  end
  Duel.SetPossibleOperationInfo`],
    ['s.filter2(c,m)\n\treturn c:IsFusionSummonableCard()', 's.filter2(c,m,e,tp)\n\treturn c:IsCanBeSpecialSummoned(e,SUMMON_TYPE_FUSION,tp,false,false) and c:IsFusionSummonableCard()'],
    ['s.filter2,tp,LOCATION_EXTRA,0,nil,mg)','s.filter2,tp,LOCATION_EXTRA,0,nil,mg,e,tp)']);
  edit(47355498,[/--Negate any card effect[\s\S]*/,`local e4=Effect.CreateEffect(c)
  e4:SetType(EFFECT_TYPE_FIELD+EFFECT_TYPE_CONTINUOUS)
  e4:SetCode(EVENT_CHAIN_SOLVING)
  e4:SetRange(LOCATION_FZONE)
  e4:SetOperation(s.disop)
  c:RegisterEffect(e4)
end
s.listed_series={SET_GRAVEKEEPERS}
function s.disop(e,tp,eg,ep,ev,re,r,rp)
  if not Duel.IsChainDisablable(ev) or not re:IsHasProperty(EFFECT_FLAG_CARD_TARGET) then return end
  local tg=Duel.GetChainInfo(ev,CHAININFO_TARGET_CARDS)
  if tg and tg:IsExists(function(c) return c:IsLocation(LOCATION_GRAVE) and c:IsRelateToEffect(re) and not c:IsHasEffect(EFFECT_NECRO_VALLEY_IM) end,1,nil) then
    Duel.NegateEffect(ev)
  end
end`]);
  edit(20932152,[/e1:SetType\(EFFECT_TYPE_FIELD\)[\s\S]*?c:RegisterEffect\(e1\)/,`e1:SetType(EFFECT_TYPE_IGNITION)
  e1:SetRange(LOCATION_HAND)
  e1:SetCategory(CATEGORY_SPECIAL_SUMMON+CATEGORY_TOGRAVE)
  e1:SetTarget(s.sptg)
  e1:SetOperation(s.spop)
  c:RegisterEffect(e1)`],[/function s.spfilter[\s\S]*/,`function s.spfilter(c)
  return c:IsMonster() and c:IsAbleToGrave()
end
function s.sptg(e,tp,eg,ep,ev,re,r,rp,chk)
  local c=e:GetHandler()
  if chk==0 then return Duel.GetLocationCount(tp,LOCATION_MZONE)>0 and c:IsCanBeSpecialSummoned(e,0,tp,false,false)
    and Duel.IsExistingMatchingCard(s.spfilter,tp,LOCATION_HAND,0,1,c) end
  Duel.SetOperationInfo(0,CATEGORY_SPECIAL_SUMMON,c,1,0,0)
end
function s.spop(e,tp,eg,ep,ev,re,r,rp)
  local c=e:GetHandler()
  if not c:IsRelateToEffect(e) or Duel.GetLocationCount(tp,LOCATION_MZONE)<=0 then return end
  Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOGRAVE)
  local g=Duel.SelectMatchingCard(tp,s.spfilter,tp,LOCATION_HAND,0,1,1,c)
  if #g>0 and Duel.SendtoGrave(g,REASON_EFFECT)>0 and g:GetFirst():IsLocation(LOCATION_GRAVE) then
    Duel.SpecialSummon(c,0,tp,tp,false,false,POS_FACEUP)
  end
end`]);
  edit(89312388,['e1:SetCost(s.coscost)','e1:SetTarget(s.coscost)'],['IsAbleToGraveAsCost','IsAbleToGrave'],
    [/\tDuel.Hint\(HINT_SELECTMSG,tp,HINTMSG_CONFIRM\)[\s\S]*?local e1=Effect.CreateEffect\(c\)/,`end
function s.cosoperation(e,tp,eg,ep,ev,re,r,rp)
  local c=e:GetHandler()
  if not c:IsRelateToEffect(e) or c:IsFacedown() then return end
  Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_CONFIRM)
  local g=Duel.SelectMatchingCard(tp,s.filter1,tp,LOCATION_EXTRA,0,1,1,nil,tp)
  if #g==0 then return end
  Duel.ConfirmCards(1-tp,g)
  Duel.Hint(HINT_SELECTMSG,tp,HINTMSG_TOGRAVE)
  local cg=Duel.SelectMatchingCard(tp,s.filter2,tp,LOCATION_DECK,0,1,1,nil,g:GetFirst())
  if #cg==0 or Duel.SendtoGrave(cg,REASON_EFFECT)==0 then return end
  e:SetLabel(cg:GetFirst():GetCode())
  local e1=Effect.CreateEffect(c)`]);
  packs.set(base,scripts);
  return scripts;
}

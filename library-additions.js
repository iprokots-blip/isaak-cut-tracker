/* Lyse personal library additions. Idempotent: each item is inserted once, then synced. */
(function(){
  const additions=[
    {
      id:'f_20261217_zooper_dooper_summer_carnival_70ml',
      name:'Zooper Dooper — Summer Carnival (70 mL)',
      serving:'1 icy pole (70 mL)',
      calories:43,
      protein:0,
      carbs:11.3,
      fat:0,
      category:'Snacks / Frozen',
      source:'Woolworths nutrition information — 70 mL serving'
    },
    {
      id:'f_20261217_small_fresh_apricot_30g',
      name:'Small Apricot — Fresh (~30 g)',
      serving:'1 small apricot (~30 g)',
      calories:11,
      protein:0.2,
      carbs:1.8,
      fat:0.1,
      category:'Fruit',
      source:'CalorieKing Australia — small 30 g raw apricot'
    },
    {
      id:'f_20260821_waterfront_pantry_iced_latte_small',
      name:'Waterfront Pantry Iced Latte — Small',
      serving:'1 small',
      calories:150,
      protein:8,
      carbs:12,
      fat:8,
      category:'Cafe / Drinks',
      source:'Estimated cafe item — full cream milk, no syrup'
    },
    {
      id:'f_20261214_zooper_dooper_original_70ml',
      name:'Zooper Dooper — Original (70 mL)',
      serving:'1 icy pole (70 mL)',
      calories:43,
      protein:0,
      carbs:11.3,
      fat:0,
      category:'Snacks / Frozen',
      source:'Nutrition information — classic 70 mL Zooper Dooper'
    }
  ];

  function install(){
    try{
      if(typeof state==='undefined'||!state||!Array.isArray(state.foods))return false;
      let changed=false;
      for(const item of additions){
        const exists=state.foods.some(f=>f.id===item.id||String(f.name||'').toLowerCase()===item.name.toLowerCase());
        if(!exists){state.foods.unshift({...item});changed=true;}
      }
      if(changed){
        if(typeof renderAll==='function')renderAll();
        if(typeof save==='function')save();
      }
      return true;
    }catch(e){console.error('Lyse library additions failed',e);return false;}
  }

  if(!install()){
    let tries=0;
    const timer=setInterval(()=>{
      if(install()||++tries>150)clearInterval(timer);
    },100);
  }
})();
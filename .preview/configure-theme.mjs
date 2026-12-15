import fs from 'node:fs';
const file='config/settings_data.json';
const config=JSON.parse(fs.readFileSync(file,'utf8'));
const current=structuredClone(config.presets.Dawn);
Object.assign(current,{type_header_font:'libre_baskerville_n4',type_body_font:'assistant_n4',page_width:1400,animations_reveal_on_scroll:false,cart_type:'page',currency_code_enabled:true});
for(const scheme of ['scheme-1','scheme-2']) Object.assign(current.color_schemes[scheme].settings,{background:scheme==='scheme-1'?'#F6F4EF':'#EEECE5',text:'#242521',button:'#242521',button_label:'#F6F4EF',secondary_button_label:'#242521'});
Object.assign(current.color_schemes['scheme-3'].settings,{background:'#242825',text:'#F6F4EF'});
config.current=current;
fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n');
for(const filename of ['sections/main-password-header.liquid','snippets/product-media.liquid']){
  let source=fs.readFileSync(filename,'utf8');
  source=source.replace(/'icon-error'(?=\s*\|\s*inline_asset_content)/g,"'icon-error.svg'").replace(/'icon-3d-model'(?=\s*\|\s*inline_asset_content)/g,"'icon-3d-model.svg'");
  fs.writeFileSync(filename,source);
}

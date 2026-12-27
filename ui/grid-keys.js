export function gridKeys(event,width){
  const directions={ArrowLeft:-1,ArrowRight:1,ArrowUp:-width,ArrowDown:width};
  if(!Object.hasOwn(directions,event.key))return;
  const buttons=[...event.currentTarget.querySelectorAll('button')],index=buttons.indexOf(event.target);
  if(index<0)return;
  event.preventDefault();
  const next=buttons[index+directions[event.key]];
  if(next)next.focus();
}

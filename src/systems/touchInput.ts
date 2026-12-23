/** Touch is deliberately separate from keybindings and gamepad state:
 * releasing a joystick must never release a physical keyboard key. */
export const touchInput={active:false,x:0,y:0,run:false,crouch:false,brake:false,firing:false};
export function resetTouchInput(){
  Object.assign(touchInput,{active:false,x:0,y:0,run:false,crouch:false,brake:false,firing:false});
}

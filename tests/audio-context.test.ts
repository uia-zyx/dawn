import {expect,test,vi} from "vitest";
import {recoverAudioContext} from "../src/config/audioContext";
const audio=(state:string)=>({state,resume:vi.fn(async()=>{})});
test("running audio is reused without calling resume or allocation",()=>{
 const running=audio("running"),create=vi.fn(()=>audio("suspended"));
 expect(recoverAudioContext(running,create)).toBe(running);expect(create).not.toHaveBeenCalled();expect(running.resume).not.toHaveBeenCalled();
});
test("suspended or interrupted context resumes on the next gesture, not a new allocation",()=>{
 for(const state of ["suspended","interrupted"]){const current=audio(state),create=vi.fn(()=>audio("running"));expect(recoverAudioContext(current,create)).toBe(current);expect(current.resume).toHaveBeenCalledOnce();expect(create).not.toHaveBeenCalled();}
});
test("missing or closed context is replaced and unlocked",()=>{
 const dead=audio("closed"),next=audio("suspended"),create=vi.fn(()=>next);expect(recoverAudioContext(dead,create)).toBe(next);expect(dead.resume).not.toHaveBeenCalled();expect(next.resume).toHaveBeenCalledOnce();expect(recoverAudioContext(undefined,create)).toBe(next);
});
test("unavailable browser, rejected resume, and synchronous resume failure do not break game",async()=>{
 expect(recoverAudioContext(undefined,()=>{throw new Error("unsupported")})).toBeUndefined();
 expect(recoverAudioContext(undefined,()=>undefined)).toBeUndefined();
 const blocked={state:"suspended",resume:vi.fn(()=>Promise.reject(new Error("NotAllowedError")))};expect(recoverAudioContext(blocked,()=>undefined)).toBe(blocked);await Promise.resolve();
 const thrown={state:"suspended",resume:vi.fn(()=>{throw Error("not available")})};expect(recoverAudioContext(thrown,()=>undefined)).toBe(thrown);
});

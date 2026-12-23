import {expect,test,vi} from "vitest";
import {boundedReadback,nextFrameRecovery,recoveryLimits} from "../src/engine/frameRecovery";
test("camera transition gives PBR effects time, including shadow-disabled mode",()=>{
 expect(nextFrameRecovery(1200,12,true,false,false)).toBe("warm");
 expect(nextFrameRecovery(8500,20,true,true,false)).toBe("warm");
 expect(nextFrameRecovery(8500,20,true,false,false)).toBe("warm");
 expect(nextFrameRecovery(15000,3,true,false,false)).toBe("warm");
 expect(nextFrameRecovery(15000,20,true,true,false)).toBe("retry-shadows");
 expect(nextFrameRecovery(15000,20,true,false,false)).toBe("canvas");
});
test("genuine empty ready frame retries shadows once, then recovers via canvas",()=>{
 expect(nextFrameRecovery(6400,20,false,true,false)).toBe("warm");
 expect(nextFrameRecovery(6600,20,false,true,false)).toBe("retry-shadows");
 expect(nextFrameRecovery(5200,20,false,false,true)).toBe("warm");
 expect(nextFrameRecovery(6500,20,false,false,true)).toBe("canvas");
});

test("readback deadline releases an unresolved probe and ignores a late completion",async()=>{
 vi.useFakeTimers();
 try{
  let complete!:(v:number)=>void;
  const pending=new Promise<number>(resolve=>{complete=resolve;});
  const observed=boundedReadback(pending);
  const check=expect(observed).rejects.toThrow("GPU frame readback timed out");
  await vi.advanceTimersByTimeAsync(recoveryLimits.readbackMs);
  await check;
  complete(7);
  await Promise.resolve();
  expect(vi.getTimerCount()).toBe(0);
 }finally{vi.useRealTimers();}
});
test("successful and rejected readbacks settle without leaking a deadline",async()=>{
 vi.useFakeTimers();
 try{
  await expect(boundedReadback(Promise.resolve(42))).resolves.toBe(42);
  await expect(boundedReadback(Promise.reject(new Error("device lost")))).rejects.toThrow("device lost");
  expect(vi.getTimerCount()).toBe(0);
 }finally{vi.useRealTimers();}
});

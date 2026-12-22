import {expect,test} from "vitest";
import {nextFrameRecovery} from "../src/engine/frameRecovery";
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

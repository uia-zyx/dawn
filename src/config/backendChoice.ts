export type RendererPreference="auto"|"webgpu"|"webgl";
export type AdapterCapability={available:boolean;software:boolean};
export const parseRenderer=(value:string|null):RendererPreference=>value==="webgpu"||value==="webgl"?value:"auto";
/** Do not force GPU emulation: that usually hurts performance and can crash browsers. */
export function chooseBackend(preference:RendererPreference,adapter:AdapterCapability){
  return preference!=="webgl"&&adapter.available&&!adapter.software?"webgpu" as const:"webgl" as const;
}

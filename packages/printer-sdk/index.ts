export type Capability = 'supported'|'unsupported'|'unverified'|'permission_required'|'temporarily_unavailable'
export type State = 'UNKNOWN'|'OFFLINE'|'IDLE'|'PREPARING'|'HEATING'|'CALIBRATING'|'PRINTING'|'PAUSED'|'FAILED'|'CANCELLED'|'COMPLETED'|'MAINTENANCE'
export interface Telemetry {
  id: string
  state: State
  job: string|null
  at: number
  percent: number|null
  remaining: number|null
  errors: string[]
  nozzle: (number|null)[]
  bed: number|null
}
export type Command = {id:string,job:string,key:string,epoch:number,expires:number,objects?:string[],confirmed:boolean}
export interface IPrinterConnector {
  connect(): Promise<void>
  disconnect(): Promise<void>
  discover(): string[]
  getCapabilities(): Record<string,Capability>
  getStatus(): State
  getTelemetry(): Telemetry
  getCameraStream(): AsyncIterable<Uint8Array>
  getSnapshot(): Promise<Uint8Array>
  getTemperatures(): Pick<Telemetry,'nozzle'|'bed'>
  getCurrentJob(): string|null
  getPrintProgress(): number|null
  getRemainingTime(): number|null
  getErrors(): string[]
  getFilamentStatus(): unknown
  getPrintHistory(): unknown[]
  getPrintObjects(): unknown[]
  uploadFile(request: Command): Promise<Telemetry>
  startPrint(request: Command): Promise<Telemetry>
  pausePrint(request: Command): Promise<Telemetry>
  resumePrint(request: Command): Promise<Telemetry>
  cancelPrint(request: Command): Promise<Telemetry>
  skipObjects(request: Command): Promise<Telemetry>
  setPrintSpeed(request: Command): Promise<Telemetry>
  setLight(request: Command): Promise<Telemetry>
}

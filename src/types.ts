export type Rule={runtime:import("./ProviderSettings").Params;id:string;title:string;category:string;enabled:boolean;content:string}
export type Config={schemaVersion:number;revision:number;updatedAt:string|null;rules:Rule[];history:{revision:number;updatedAt:string|null;snapshot:Config}[]}

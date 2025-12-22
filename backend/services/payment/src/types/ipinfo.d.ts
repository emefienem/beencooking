// backend/services/payment/src/types/ipinfo.d.ts
declare module "ipinfo" {
  interface IPInfo {
    ip: string;
    city?: string;
    region?: string;
    country?: string;
    loc?: string;
    org?: string;
    postal?: string;
    timezone?: string;
  }

  interface Options {
    token?: string;
  }

  function ipinfo(ip?: string, opts?: Options): Promise<IPInfo>;

  export = ipinfo;
}

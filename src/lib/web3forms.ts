// Public access key, safe to ship client-side per web3forms.com.
export const WEB3FORMS_ACCESS_KEY =
  process.env.NEXT_PUBLIC_WEB3FORMS_KEY ?? 'd1d87e0c-c9c2-4e71-afd6-d329767c23da';

export async function submitToWeb3Forms(data: FormData): Promise<boolean> {
  const response = await fetch('https://api.web3forms.com/submit', { method: 'POST', body: data });
  const json = (await response.json()) as { success?: boolean };
  return json.success === true;
}

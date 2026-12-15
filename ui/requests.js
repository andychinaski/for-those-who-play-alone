export async function postGame(path,body) {
  const response = await fetch('/api/v1/sessions'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(6000),
    body:JSON.stringify({requestId:crypto.randomUUID(),...body})
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.error?.code || 'REQUEST_FAILED');
  return result.data;
}

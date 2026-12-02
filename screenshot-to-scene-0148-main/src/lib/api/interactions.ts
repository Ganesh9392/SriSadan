import { apiRequest } from "@/lib/api/client";

export async function submitContactInquiry(payload: {
  name: string;
  email: string;
  phone: string;
  kind: string;
  message: string;
}): Promise<{ id: string; message: string }> {
  return await apiRequest<{ id: string; message: string }>("/api/v1/contact/", {
    method: "POST",
    body: payload,
    auth: false,
  });
}

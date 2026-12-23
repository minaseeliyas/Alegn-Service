export type Listing = {
  id: string; title: string; description: string | null; price: number | null;
  currency: string; category: string; city: string | null; image_url: string | null;
  created_at: string; seller_id: string;
};
export type Job = {
  id: string; title: string; company_name: string; location: string;
  employment_type: string; workplace_type: string; description: string;
  requirements: string | null; created_at: string;
};

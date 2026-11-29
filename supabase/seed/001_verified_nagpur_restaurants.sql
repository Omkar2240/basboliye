-- Verified Nagpur restaurants & menu items captured from live Swiggy Food MCP responses
-- Run this in Supabase SQL Editor after 001_initial_schema.sql

insert into public.restaurants (
  external_id, name, image_url, cuisines, area, city, rating, is_open, swiggy_url, swiggy_verified, data_source
) values
(
  '1234775',
  'Biryani Panda',
  'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/5/16/8a16da21-6557-422a-b950-068dc0f81457_f424e8f4-4589-410c-9c64-3c1ae376fbe3.png',
  array['Biryani', 'North Indian', 'Hyderabadi'],
  'Pratap Nagar',
  'Nagpur',
  4.2,
  true,
  'https://www.swiggy.com/city/nagpur/biryani-panda-pratap-nagar-rest1234775',
  true,
  'supabase_verified'
),
(
  '663116',
  'Mughal Darbar',
  'https://media-assets.swiggy.com/swiggy/image/upload/73121d5087a57de4fb3a971e1b6854af',
  array['Biryani', 'North Indian', 'Mughlai', 'Chinese'],
  'Pratap Nagar',
  'Nagpur',
  4.2,
  true,
  'https://www.swiggy.com/city/nagpur/mughal-darbar-pratap-nagar-rest663116',
  true,
  'supabase_verified'
),
(
  '198363',
  'The Biryani Life',
  'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/8/24/8665d21c-d363-4e33-b797-3f662ab12573_437fc69e-b98f-4c5c-9b90-f25ea4976450.jpeg',
  array['Biryani', 'Mughlai', 'Lucknowi', 'Hyderabadi'],
  'Trimurti Nagar',
  'Nagpur',
  4.3,
  true,
  'https://www.swiggy.com/city/nagpur/the-biryani-life-trimurti-nagar-rest198363',
  true,
  'supabase_verified'
),
(
  '53416',
  'Behrouz Biryani',
  'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/2/2/8579fdd2-d448-4b34-8b6c-19a9d99649ad_324a5c58-910f-4567-83e5-174d560438ee.jpeg',
  array['Biryani', 'North Indian', 'Kebabs', 'Mughlai'],
  'Trimurti Nagar',
  'Nagpur',
  4.3,
  true,
  'https://www.swiggy.com/city/nagpur/behrouz-biryani-trimurti-nagar-rest53416',
  true,
  'supabase_verified'
),
(
  '59789',
  'Al Zam Zam',
  'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2024/10/16/26a97096-39e2-4413-b8f4-278ff8120afc_3d36765f-8af5-455d-b651-5183f999f0d9.JPG',
  array['Biryani', 'Mughlai', 'Tandoor', 'North Indian'],
  'Dharampeth',
  'Nagpur',
  4.2,
  true,
  'https://www.swiggy.com/city/nagpur/al-zam-zam-dharampeth-rest59789',
  true,
  'supabase_verified'
)
on conflict (external_id) do nothing;

insert into public.menu_items (restaurant_id, name, image_url, price_inr, veg_type, tags, meal_types)
select r.id, v.name, v.image_url, v.price_inr, v.veg_type, v.tags, v.meal_types
from public.restaurants r
join (
  values
    ('1234775', 'Saffron Hyderabadi Chicken Dum Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/5/16/8a16da21-6557-422a-b950-068dc0f81457_f424e8f4-4589-410c-9c64-3c1ae376fbe3.png', 240, 'non_veg', array['spicy','biryani','bestseller'], array['lunch','dinner']),
    ('1234775', 'Saffron Hyderabadi Dum Aloo Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/4/9/03e923d1-3a93-49d1-8738-33771ba9c672_e28b8ff9-c7a9-4047-b19d-169e0920afe7.png', 199, 'veg', array['spicy','biryani','affordable'], array['lunch','dinner']),
    ('1234775', 'Saffron Chicken 65 Dum Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/2/10/738a9f96-6e6e-4491-bf2f-d9e57fb9084e_49b0c5fd-7979-453b-9c5b-be5880bebb6b.png', 259, 'non_veg', array['spicy','crispy','biryani'], array['lunch','dinner']),
    ('663116', 'Chicken Dum Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/73121d5087a57de4fb3a971e1b6854af', 290, 'non_veg', array['spicy','biryani'], array['lunch','dinner']),
    ('663116', 'Egg Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2025/1/29/0a96cb06-108b-40a9-a64d-0944b9a81cc5_ec246976-aa1a-4c7c-bda1-afbb5cd62934.jpg', 340, 'egg', array['biryani'], array['lunch','dinner']),
    ('198363', 'Hyderabadi Chicken Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/8/24/8665d21c-d363-4e33-b797-3f662ab12573_437fc69e-b98f-4c5c-9b90-f25ea4976450.jpeg', 220, 'non_veg', array['spicy','biryani','affordable'], array['lunch','dinner']),
    ('53416', 'Lazeez Bhuna Murgh Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2026/2/2/8579fdd2-d448-4b34-8b6c-19a9d99649ad_324a5c58-910f-4567-83e5-174d560438ee.jpeg', 349, 'non_veg', array['spicy','biryani'], array['lunch','dinner']),
    ('59789', 'Special Chicken Dum Biryani', 'https://media-assets.swiggy.com/swiggy/image/upload/FOOD_CATALOG/IMAGES/CMS/2024/10/16/26a97096-39e2-4413-b8f4-278ff8120afc_3d36765f-8af5-455d-b651-5183f999f0d9.JPG', 240, 'non_veg', array['spicy','biryani','affordable'], array['lunch','dinner'])
) as v(external_id, name, image_url, price_inr, veg_type, tags, meal_types)
on r.external_id = v.external_id
where not exists (
  select 1 from public.menu_items m where m.restaurant_id = r.id and m.name = v.name
);

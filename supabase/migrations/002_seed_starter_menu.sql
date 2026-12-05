-- Editable starter menu for Zack & Medelin (prices in USD)
insert into public.menu_items (name, category, price, is_active, sort_order)
values
  ('Pan con Chancho', 'desayuno', 7.00, true, 10),
  ('Pan con Pollo', 'desayuno', 6.50, true, 20),
  ('Pan con Chicharrón', 'desayuno', 8.00, true, 30),
  ('Tamal Criollo', 'desayuno', 5.00, true, 40),
  ('Desayuno Completo', 'desayuno', 9.00, true, 50),
  ('Almuerzo del Día', 'almuerzo', 12.00, true, 60),
  ('Arroz con Pollo', 'almuerzo', 12.00, true, 70),
  ('Seco de Res', 'almuerzo', 13.00, true, 80),
  ('Lomo Saltado', 'almuerzo', 14.00, true, 90),
  ('Café Pasado', 'bebida', 2.50, true, 100),
  ('Jugo Natural', 'bebida', 3.50, true, 110),
  ('Chicha Morada', 'bebida', 3.00, true, 120),
  ('Porción Extra', 'extra', 2.00, true, 130);

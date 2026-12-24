-- Optional development catalog. Apply only to an isolated Supabase project.
-- No fictitious users, memberships, Entradas or messages are inserted.
begin;
insert into nhur_private.spaces(id,name,description,category,art,accent,rules,visibility) values
('pixel','Pixel Artists','Pequeños píxeles. Universos infinitos. Comparte procesos y encuentra tu próximo proyecto.','Arte','pixel','cyan','["Comparte creaciones propias o acredita a su autor.","Da opiniones con respeto.","No compartas información privada."]','public'),
('role','Rol & Aventuras','Toda gran historia empieza con alguien que se atreve a imaginar.','Fantasía','role','amber','["Acuerda los límites de la historia.","Respeta las Máscaras de otras personas.","Los permisos y las reglas se aplican a la cuenta."]','public'),
('orbit','Órbita creativa','Un lugar para ideas en construcción, música y bocetos.','Creación','world','violet','["Cuida a las personas y sus procesos.","Acredita las referencias.","Comparte sin spam."]','public')
on conflict(id) do nothing;
insert into nhur_private.channels(id,space_id,name,description,accent) values
('pixel-plaza','pixel','La plaza','Conversación, ideas y descubrimientos.',null),
('pixel-process','pixel','Bocetos y procesos','Del primer píxel al último detalle.','violet'),
('pixel-guides','pixel','Guías y recursos','Lo que aprendimos, para quien venga después.',null),
('role-tavern','role','La posada','Encuentra tu próxima compañía de aventuras.',null),
('role-lore','role','Historias abiertas','Personajes y mundos escritos entre todos.','rose'),
('orbit-lab','orbit','Laboratorio','Ensayos y pequeños grandes avances.',null)
on conflict(id) do nothing;
commit;


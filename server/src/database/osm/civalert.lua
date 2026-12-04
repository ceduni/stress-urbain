-- Script de style pour osm2pgsql, utilisé pour importer le fichier montreal.osm.pbf.
-- Il garde seulement les lieux utiles à la détection des zones (écoles, garderies,
-- stations, pistes cyclables, rues résidentielles, santé, parcs, résidences pour aînés)
-- et les met dans la table osm_zone_features. Tout le reste de la carte est ignoré.

-- Table créée par l'import. On garde le nom, les étiquettes OSM utiles,
-- toutes les étiquettes en JSON et la forme du lieu (point, ligne ou surface).
local features = osm2pgsql.define_table({
    name = 'osm_zone_features',

    ids = {
        type = 'any',
        type_column = 'osm_type',
        id_column = 'osm_id',
    },

    columns = {
        { column = 'name', type = 'text' },
        { column = 'amenity', type = 'text' },
        { column = 'healthcare', type = 'text' },
        { column = 'public_transport', type = 'text' },
        { column = 'highway', type = 'text' },
        { column = 'railway', type = 'text' },
        { column = 'leisure', type = 'text' },
        { column = 'childcare', type = 'text' },
        { column = 'social_facility', type = 'text' },
        { column = 'social_facility_for', type = 'text' },
        { column = 'cycleway', type = 'text' },
        { column = 'tags', type = 'jsonb', not_null = true },

        {
            column = 'geom',
            type = 'geometry',
            projection = 4326,
            not_null = true,
        },
    },
})

-- Listes des valeurs OSM qui nous intéressent, rangées par étiquette.
-- Par exemple amenity=school pour une école ou leisure=park pour un parc.
local relevant_amenities = {
    school = true,
    kindergarten = true,
    childcare = true,
    hospital = true,
    clinic = true,
    doctors = true,
    nursing_home = true,
    social_facility = true,
    bus_station = true,
}

local relevant_healthcare = {
    hospital = true,
    clinic = true,
    doctor = true,
    doctors = true,
}

local relevant_public_transport = {
    station = true,
    platform = true,
    stop_position = true,
}

local relevant_highways = {
    bus_stop = true,
    cycleway = true,
    residential = true,
    living_street = true,
}

local relevant_railways = {
    station = true,
    halt = true,
    subway_entrance = true,
    platform = true,
    tram_stop = true,
}

local relevant_leisure = {
    park = true,
    playground = true,
}

-- Vérifie si une valeur fait partie d'une des listes ci-dessus
local function value_is_in(values, value)
    return value ~= nil and values[value] == true
end

-- Vérifie si une rue a une piste ou une bande cyclable
local function has_cycleway_tag(tags)
    for key, value in pairs(tags) do
        local is_cycleway_key =
            key == 'cycleway'
            or string.match(key, '^cycleway:')

        local is_real_cycleway =
            value ~= 'no'
            and value ~= 'none'
            and value ~= 'separate'

        if is_cycleway_key and is_real_cycleway then
            return true
        end
    end

    return false
end

-- Dit si un objet OSM est utile pour nous. Sinon, on ne l'importe pas.
local function is_relevant(tags)
    if value_is_in(relevant_amenities, tags.amenity) then
        return true
    end

    if value_is_in(relevant_healthcare, tags.healthcare) then
        return true
    end

    if value_is_in(
        relevant_public_transport,
        tags.public_transport
    ) then
        return true
    end

    if value_is_in(relevant_highways, tags.highway) then
        return true
    end

    if value_is_in(relevant_railways, tags.railway) then
        return true
    end

    if value_is_in(relevant_leisure, tags.leisure) then
        return true
    end

    if tags.childcare and tags.childcare ~= 'no' then
        return true
    end

    return has_cycleway_tag(tags)
end

-- Dit si un objet fermé doit être gardé comme une surface (le terrain d'une école,
-- un parc) plutôt que comme une simple ligne
local function is_area_feature(tags)
    if value_is_in(relevant_amenities, tags.amenity) then
        return tags.amenity ~= 'bus_stop'
    end

    if value_is_in(relevant_healthcare, tags.healthcare) then
        return true
    end

    if value_is_in(relevant_leisure, tags.leisure) then
        return true
    end

    if tags.public_transport == 'station'
        or tags.public_transport == 'platform'
    then
        return true
    end

    if tags.railway == 'station'
        or tags.railway == 'platform'
    then
        return true
    end

    return false
end

-- Ajoute un lieu dans la table. On prend le nom français s'il existe.
local function insert_feature(object, geometry)
    features:insert({
        name = object.tags['name:fr']
            or object.tags.name,

        amenity = object.tags.amenity,
        healthcare = object.tags.healthcare,
        public_transport = object.tags.public_transport,
        highway = object.tags.highway,
        railway = object.tags.railway,
        leisure = object.tags.leisure,
        childcare = object.tags.childcare,
        social_facility = object.tags.social_facility,

        social_facility_for =
            object.tags['social_facility:for'],

        cycleway = object.tags.cycleway,
        tags = object.tags,
        geom = geometry,
    })
end

-- Les trois fonctions suivantes sont appelées par osm2pgsql pour chaque objet
-- de la carte. Un node est un point, un way est une ligne ou un contour,
-- une relation regroupe plusieurs morceaux, comme un grand parc.
function osm2pgsql.process_node(object)
    if not is_relevant(object.tags) then
        return
    end

    insert_feature(object, object:as_point())
end

function osm2pgsql.process_way(object)
    if not is_relevant(object.tags) then
        return
    end

    if object.is_closed and is_area_feature(object.tags) then
        insert_feature(object, object:as_polygon())
        return
    end

    insert_feature(object, object:as_linestring())
end

function osm2pgsql.process_relation(object)
    if not is_relevant(object.tags) then
        return
    end

    if object.tags.type ~= 'multipolygon' then
        return
    end

    insert_feature(object, object:as_multipolygon())
end
-- Script de style pour osm2pgsql, pour la recherche de lieux par leur nom.
-- Il garde les lieux connus qui ont un nom (universités, cégeps, écoles, centres
-- sportifs, bibliothèques, musées, centres commerciaux, stations...) et les met
-- dans la table osm_places, avec un seul point par lieu.
-- Ça permet de chercher "CEPSUM" ou "Université de Montréal" dans l'app.
-- Ce script ne touche pas à la table osm_zone_features de civalert.lua.

local places = osm2pgsql.define_table({
    name = 'osm_places',

    ids = {
        type = 'any',
        type_column = 'osm_type',
        id_column = 'osm_id',
    },

    columns = {
        { column = 'name', type = 'text', not_null = true },
        -- Autres noms du lieu (nom court, ancien nom...), utiles pour la recherche
        { column = 'other_names', type = 'text' },
        -- Type du lieu, par exemple amenity=university
        { column = 'kind_key', type = 'text', not_null = true },
        { column = 'kind_value', type = 'text', not_null = true },
        -- Adresse écrite dans OpenStreetMap, quand elle existe
        { column = 'address', type = 'text' },
        -- Un seul point par lieu, au milieu du bâtiment ou du terrain
        { column = 'geom', type = 'point', projection = 4326, not_null = true },
    },
})

-- Les types de lieux gardés, rangés par étiquette OpenStreetMap
local kept = {
    amenity = {
        university = true, college = true, school = true, kindergarten = true,
        library = true, community_centre = true, arts_centre = true,
        theatre = true, cinema = true, hospital = true, clinic = true,
        townhall = true, courthouse = true, police = true, fire_station = true,
        marketplace = true, bus_station = true, social_facility = true,
        place_of_worship = true, conference_centre = true, events_venue = true,
    },
    leisure = {
        sports_centre = true, stadium = true, park = true, playground = true,
        ice_rink = true, swimming_pool = true, fitness_centre = true,
        garden = true, nature_reserve = true, sports_hall = true,
    },
    tourism = {
        museum = true, attraction = true, gallery = true, viewpoint = true,
        zoo = true, aquarium = true,
    },
    shop = {
        mall = true, department_store = true, supermarket = true,
    },
    railway = {
        station = true,
    },
    public_transport = {
        station = true,
    },
    building = {
        university = true, college = true, school = true, hospital = true,
        stadium = true, sports_hall = true, civic = true, public = true,
    },
}

-- Ordre de priorité si un lieu a plusieurs étiquettes
local key_order = { 'amenity', 'leisure', 'tourism', 'shop', 'railway', 'public_transport', 'building' }

-- Renvoie l'étiquette qui fait garder le lieu, ou nil
local function find_kind(tags)
    for _, key in ipairs(key_order) do
        local value = tags[key]
        if value and kept[key][value] then
            -- Une station de métro est marquée station=subway
            if value == 'station' and tags.station == 'subway' then
                return key, 'subway_station'
            end
            return key, value
        end
    end
    return nil, nil
end

-- Réunit les autres noms connus du lieu, séparés par des virgules
local function other_names(tags, main_name)
    local names = {}
    for _, key in ipairs({ 'name', 'name:fr', 'name:en', 'short_name', 'alt_name', 'official_name', 'old_name' }) do
        local value = tags[key]
        if value and value ~= main_name then
            table.insert(names, value)
        end
    end
    if #names == 0 then
        return nil
    end
    return table.concat(names, ', ')
end

-- Adresse "numéro rue" si OpenStreetMap la connaît
local function address(tags)
    local street = tags['addr:street']
    if not street then
        return nil
    end
    local number = tags['addr:housenumber']
    if number then
        return number .. ' ' .. street
    end
    return street
end

local function insert_place(object, geometry)
    local tags = object.tags
    local main_name = tags['name:fr'] or tags.name
    if not main_name then
        return
    end

    local key, value = find_kind(tags)
    if not key then
        return
    end

    places:insert({
        name = main_name,
        other_names = other_names(tags, main_name),
        kind_key = key,
        kind_value = value,
        address = address(tags),
        geom = geometry,
    })
end

-- Un point garde sa position. Un contour ou une relation donne son centre.
function osm2pgsql.process_node(object)
    insert_place(object, object:as_point())
end

function osm2pgsql.process_way(object)
    if object.is_closed then
        insert_place(object, object:as_polygon():centroid())
    else
        insert_place(object, object:as_linestring():centroid())
    end
end

function osm2pgsql.process_relation(object)
    if object.tags.type == 'multipolygon' then
        insert_place(object, object:as_multipolygon():centroid())
    end
end

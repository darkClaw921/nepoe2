local json=require('dkjson')
local bases={}
local files={'amulet','axe','belt','body','boots','bow','claw','coin','crossbow','dagger','fishing','flail','flask','focus','gloves','helmet','incursionlimb','jewel','mace','quiver','ring','sceptre','shield','spear','staff','sword','talisman','traptool','wand'}
for _,name in ipairs(files) do
 dofile('Data/Bases/'..name..'.lua')(bases)
end
for name,data in pairs({items=bases,jewels=dofile("TreeData/1_0/tree.lua").jewelSlots,gems=dofile("Data/Gems.lua")}) do
 local f=io.open('../'..name..'.json','w')
 f:write(json.encode(data))
 f:close()
end
-- PoB labels skills supplied by equipment and allocated tree nodes in the
-- resolved granted effects, after loading the skill modules.
local out = assert(io.open("../grants.json","w"))
dofile("planner.lua")
local grants = {}
for id,gem in pairs(data.gems) do
    if not gem.grantedEffect.support then
        if gem.grantedEffect.fromTree then grants[id] = "tree"
        elseif gem.grantedEffect.fromItem or id:find("SkillGemPlayerDefault") then grants[id] = "item" end
    end
end
out:write(json.encode(grants))
out:close()

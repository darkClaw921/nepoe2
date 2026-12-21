-- Our bridge to the pinned community PoB2 headless engine. No network, patcher or user files.
arg = {}
unpack = table.unpack
loadstring = function(s) return load(s, nil, "t") end
jit = { opt={start=function()end}, off=function()end }
bit = bit32
bit.tobit = function(n)
    n = bit32.band(n, 0xffffffff)
    return n >= 2147483648 and n - 4294967296 or n
end
package.path = "./?.lua;./?/init.lua"
package.cpath = ""
package.loaded["lua-utf8"] = string -- only used by display controls
package.loaded.sha2 = {} -- unused sign-in code
package.loaded.jit = jit
io.read = function() return nil end
local open = io.open
io.open = function(path,mode)
    if mode and mode:find("[wa+]") then return nil end
    return open(path,mode)
end
os.getenv = function() return nil end
local fmt = string.format
-- LuaJIT accepts non-finite values in %d breakdown labels for disabled stats.
string.format = function(f,...)
    local ok,r = pcall(fmt,f,...)
    if ok then return r end
    if r:find("not a number in proper range",1,true) then
        return fmt((f:gsub("%%d","%%.0f")),...)
    end
    error(r,2)
end
dofile("HeadlessWrapper.lua")
assert(build and build.calcsTab, __mainObject__.promptMsg)
collectgarbage("collect")
local json = require("dkjson")
local config = build.configTab
local defaults = {}
for name,value in pairs(config.input) do defaults[name] = value end
local attributes = {"Strength","Dexterity","Intelligence"}
local function importTree(input, warnings)
    -- The same spec is reused between requests. Clear attribute and variant
    -- overrides before importing the next character.
    for id in pairs(build.spec.hashOverrides) do
        local raw=build.spec.tree.nodes[id]
        if raw and (raw.isAttribute or raw.isMultipleChoiceVariant) and build.spec.nodes[id] then
            build.spec:ReplaceNode(build.spec.nodes[id],raw)
        end
    end
    local asc = build.spec.tree.internalAscendNameMap[input.asc]
    if input.asc and input.asc ~= "" and not asc then warnings[#warnings+1] = "asc" end
    local nodes, variants = {}, {}
    for _,id in ipairs(input.ids) do
        if build.spec.nodes[id] then nodes[#nodes+1]=id else warnings[#warnings+1]="node:"..id end
        -- Without an explicit variant PoB merges the three mutually exclusive
        -- flame colours of Lucid Dreaming, suppressing the purple flame buff.
        if id == 52395 and (input.config.purpleFlameStacks or 0) > 0 then
            variants[id] = {variantEffectId=664} -- Choice of Power
        end
    end
    build.spec:ImportFromNodeList(nil,input.hero,asc and asc.ascendClassId or 0,0,nodes,{},variants,{})
    for id, choice in pairs(input.attrs) do
        local n = tonumber(id)
        if build.spec.allocNodes[n] and attributes[choice+1] then
            local index = build.spec:GetAttributeIndexForNodeId(n, attributes[choice+1])
            if index>0 then
                build.spec:SwitchAttributeNode(n,index)
                local override=build.spec.hashOverrides[n]
                if override then build.spec:ReplaceNode(build.spec.nodes[n],override) end
            end
        end
    end
end

local function equip(gear, warnings)
    local tab = build.itemsTab
    for _,slot in pairs(tab.slots) do
        if slot.selItemId and slot.selItemId ~= 0 then slot:SetSelItemId(0) end
    end
    wipeTable(tab.items)
    wipeTable(tab.itemOrderList)
    wipeTable(build.spec.jewels)
    for _,entry in ipairs(gear) do
        local slot = tab.slots[entry.slot]
        local item = new("Item"):Item(entry.text)
        if item.base and (slot or entry.node) then
            tab:AddItem(item, true)
            entry.equipped=item
            if entry.node then
                build.spec.jewels[entry.node] = item.id
                if slot then slot.selItemId = item.id end
            else
                slot:SetSelItemId(item.id)
                if slot.controls.activate then
                    slot.active = entry.active or false
                    slot.controls.activate.state = slot.active
                end
            end
            for _,lines in ipairs({item.implicitModLines,item.explicitModLines,item.runeModLines}) do
                for _,mod in ipairs(lines or {}) do
                    if mod.extra or not mod.modList then
                        warnings[#warnings+1] = "mod:"..entry.slot..":"..mod.line
                    end
                end
            end
        else
            warnings[#warnings+1] = "slot:"..entry.slot
        end
    end
end

local function skills(input,warnings)
    local tab = build.skillsTab
    wipeTable(tab.socketGroupList)
    wipeTable(tab.skillSets[tab.activeSkillSetId].removedSocketGroupList)
    for index,group in ipairs(input.skills) do
        local node = {elem="Skill",attrib={enabled=tostring(group.enabled~=false),set1="true",set2="true",set3="true",
            source=group.binding and group.binding.source,slot=group.binding and group.binding.slot,
            includeInFullDPS=tostring(group.include==true),groupCount=group.count or 1,mainActiveSkill=group.active or 1}}
        for i, link in ipairs(group.links) do
            local gem = data.gems[link.id]
            if gem then
                local child = {elem="Gem",attrib={nameSpec=gem.name,gemId=gem.gameId,variantId=gem.variantId,level=link.level or 1,
                    quality=link.quality or 0,enabled=tostring(link.enabled~=false),skillPart=link.part,skillStageCount=link.stages}}
                if link.set then
                    child[1] = {elem="StatSetIndex",attrib={grantedEffect=link.effect or gem.grantedEffectId,index=link.set}}
                end
                node[#node+1] = child
            else
                warnings[#warnings+1]="gem:"..index..":"..i
            end
        end
        tab:LoadSkill(node,1)
    end
    build.mainSocketGroup = input.main or 1
end

local function numbers(src)
    local out = {}
    for key,n in pairs(src or {}) do
        if type(n)=="number" and n==n and math.abs(n)<1e100 then out[key]=n end
    end
    return out
end

local function options(input)
    wipeTable(config.input)
    for k,v in pairs(defaults) do
        if k:sub(1,5)=="quest" and v==true and not input.quests then
            config.input[k]=false
        else
            config.input[k]=v
        end
    end
    for k,v in pairs(input.config) do config.input[k]=v end
    config:BuildModList()
end

local function describe(skill)
    local effect = skill.activeEffect.grantedEffect
    local sets,parts = {},{}
    for i,group in ipairs(effect.statSets or {}) do sets[i]=group.label or tostring(i) end
    for i,part in ipairs(effect.parts or {}) do parts[i]=part.name or tostring(i) end
    return {id=effect.id,name=effect.name,sets=sets,parts=parts}
end

-- Read the active weapon set after PoB has applied the level and attribute
-- limits. Skills from passive nodes also use the character's actual level.
local function grants()
    local result = {}
    for _,group in ipairs(build.skillsTab.socketGroupList) do
        local active = group.gemList[1]
        if active and group.source and (active.fromItem or active.fromTree)
            and group.usingSkillSet == 1 then
            result[#result+1] = {id=active.skillId, level=active.level, slot=group.slot,
                source=group.source, kind=active.fromTree and "tree" or "item",
                node=group.sourceNode and group.sourceNode.id, noSupports=group.noSupports}
        end
    end
    return result
end

local function resolveGrants(input, warnings)
    local available
    local groups, main = {}, 1
    for index, group in ipairs(input.skills) do
        if group.grant then
            -- Resolve the source before loading any gem links. Otherwise PoB's
            -- legacy migration can treat a missing item skill as a regular gem.
            if not available then
                skills({skills={}},warnings)
                options(input)
                build.calcsTab.calcs.buildOutput(build,"MAIN")
                available=grants()
                wipeGlobalCache()
            end
            local link=group.links[1]
            local gem=data.gems[link.id]
            for _,grant in ipairs(available) do
                if gem and grant.id==gem.grantedEffectId and grant.kind==group.grant
                    and (not group.binding or grant.level>group.binding.level) then
                    group.binding=grant
                end
            end
            if group.binding then
                link.level=group.binding.level
                link.quality=0
                if group.binding.noSupports then group.links={link} end
            else
                warnings[#warnings+1]="grant:"..link.id..":"..group.grant
                if index==input.main then input.missingMain=true end
            end
        end
        if not group.grant or group.binding then
            groups[#groups+1]=group
            if index==input.main then main=#groups end
        end
    end
    input.skills, input.main = groups, main
end

local function report(env, input, warnings)
    local player=env.player
    local main=player.mainSkill
    local result = {stats=numbers(player.output),mainHand=numbers(player.output.MainHand),offHand=numbers(player.output.OffHand),
        warnings=warnings, compatible={}, modes={}, linked={}, name=main.activeEffect.grantedEffect.name,
        level=main.activeEffect.level, reason=main.disableReason, disabled=(main.activeEffect.statSet.skillFlags or {}).disable or false,
        ascend=build.spec.curAscendClassName, class=build.spec.curClassName}
    result.grants = grants()
    result.items = {}
    for _,entry in ipairs(input.gear) do
        local item = entry.equipped
        if item then
            local stats = numbers(item.weaponData and item.weaponData[entry.slot=="Weapon 2" and 2 or 1] or item.armourData)
            result.items[entry.slot]=stats
        end
    end
    result.full = {}
    for _,item in ipairs(player.output.SkillDPS or {}) do
        result.full[#result.full+1]={name=item.name,count=item.count,dps=item.dps}
    end
    if input.missingMain then
        result.missingMain=true
        result.disabled=true
        result.name, result.level, result.reason = nil, nil, nil
        result.stats.CombinedDPS=0
        return result
    end
    if main.activeStageCount then
        result.maxStages=main.skillModList:Sum("BASE", main.skillCfg, "Multiplier:"..main.activeEffect.grantedEffect.name:gsub("%s+", "").."MaxStages")
    end
    if env.minion then
        result.minion=numbers(env.minion.output)
        result.minionHand=numbers(env.minion.output.MainHand)
    end
    local socketGroup=build.skillsTab.socketGroupList[build.mainSocketGroup]
    if socketGroup then
        for _,skill in ipairs(socketGroup.displaySkillList or {}) do
            result.modes[#result.modes+1]=describe(skill)
        end
        for i,gem in ipairs(socketGroup.gemList) do
            if i>1 then
                local supported=false
                for _,effect in ipairs(main.effectList) do
                    if effect.srcInstance==gem then supported=true end
                end
                result.linked[i-1]=supported
            end
        end
    end
    for id,gem in pairs(data.gems) do
        local effect=gem.grantedEffect
        if effect and effect.support and calcLib.canGrantedEffectSupportActiveSkill(effect,main) then
            result.compatible[#result.compatible+1]=id
        end
    end
    return result
end

function planner(request)
    local input = assert(json.decode(request))
    local warnings = {}
    wipeGlobalCache()
    build.characterLevelAutoMode=false
    build.characterLevel=input.level
    importTree(input,warnings)
    equip(input.gear,warnings)
    resolveGrants(input,warnings)
    skills(input,warnings)
    options(input)
    local env=build.calcsTab.calcs.buildOutput(build,"MAIN")
    local result=report(env,input,warnings)
    if collectgarbage("count") > 215000 then collectgarbage("collect") end
    return json.encode(result)
end

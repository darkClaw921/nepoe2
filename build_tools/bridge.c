/* The worker loads trusted, packaged sources only. Requests are JSON, never Lua. */
#include "lua.h"
#include "lauxlib.h"
#include "lualib.h"
#include <emscripten.h>

static lua_State *engine;

static int traceback(lua_State *L) {
    luaL_traceback(L, L, lua_tostring(L, 1), 1);
    return 1;
}

EMSCRIPTEN_KEEPALIVE
const char *start_engine(void) {
    engine = luaL_newstate();
    if (!engine) return "Lua initialization failed";
    luaL_openlibs(engine);
    lua_pushcfunction(engine, traceback);
    if (luaL_loadfilex(engine, "planner.lua", "t") || lua_pcall(engine, 0, 0, 1))
        return lua_tostring(engine, -1);
    return "";
}

EMSCRIPTEN_KEEPALIVE
const char *calculate(const char *data) {
    lua_settop(engine, 1);
    lua_getglobal(engine, "planner");
    lua_pushstring(engine, data);
    lua_pcall(engine, 1, 1, 1);
    return lua_tostring(engine, -1);
}

-- Exports a character drawn in Aseprite to the sheet that the desktop wizard reads:
--   aseprite -b --script-param from=astrowizzy.aseprite \
--     --script-param to=desktop/assets/characters/astrowizzy.png --script scripts/export-character.lua
-- One row for each animation, as in desktop/assets/characters/sheet.json. Layers whose name
-- starts with "template" are left out. The drawing itself isn't changed.
local SIZE = 32
-- The dark gray of the drawings looks washed out over a desktop
local GRAY = app.pixelColor.rgba(0x46, 0x46, 0x51)
local DARK = app.pixelColor.rgba(0x12, 0x12, 0x1a)
local ROWS = {
  { "idle", 4 }, { "blink", 1 }, { "walk", 4 }, { "talk", 4 },
  { "cast", 4 }, { "sleep", 2 }, { "happy", 4 }, { "fall", 1 },
}

local sprite = assert(app.open(app.params.from), "Could not open the drawing")
assert(sprite.width == SIZE and sprite.height == SIZE, "Each frame must be 32 x 32")
for _, layer in ipairs(sprite.layers) do
  if layer.name:sub(1, 8) == "template" then layer.isVisible = false end
end
local tags = {}
for _, tag in ipairs(sprite.tags) do tags[tag.name] = tag end

local sheet = Image(SIZE * 4, SIZE * #ROWS, ColorMode.RGB)
for row, animation in ipairs(ROWS) do
  local name, frames = animation[1], animation[2]
  local tag = assert(tags[name], "No animation called " .. name)
  assert(tag.frames == frames, name .. " must have " .. frames .. " frames")
  for frame = 0, frames - 1 do
    local image = Image(SIZE, SIZE, ColorMode.RGB)
    image:drawSprite(sprite, tag.fromFrame.frameNumber + frame)
    assert(not image:isEmpty(), name .. " has an empty frame")
    sheet:drawImage(image, Point(frame * SIZE, (row - 1) * SIZE))
  end
end
for pixel in sheet:pixels() do
  if pixel() == GRAY then pixel(DARK) end
end
sheet:saveAs(app.params.to)
print("Exported " .. app.params.to)

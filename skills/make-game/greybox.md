# Grey boxes

A grey box is the wooden frame of a house: it proves the layout and the rules before anyone paints. Studios start here too.

## Rules

- **Shapes only**: boxes, spheres, cylinders, capsules. Two or three greys so the player, the ground and the hazards read apart.
- **Real sizes in metres.** The player is about 1.8 m tall (a car about 4 m long). Every later model is scaled against this.
- **Readable from the camera.** If you cannot tell what to do from a screenshot, the level is not ready.
- **Name tunables** at the top of the file (`SPEED`, `JUMP`, `ROUND_SECONDS`) so the fun pass is a numbers game.
- **Input in one place.** Keyboard, touch and `window.__game.setInput` all write the same `input` object.
- **Pause when hidden.** Stop the loop when the tab is hidden or the canvas is off screen.

## The fun checklist

Ask the user, after they play:

1. Do you know what to do within five seconds?
2. Does the main action feel good on its own (driving, jumping, shooting)?
3. Is there a moment you want to repeat?
4. Does losing feel fair?
5. Would you press "play again"?

Every "no" is the next tuning round.

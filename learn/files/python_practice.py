"""Workshop Python practice. Try each one yourself before scrolling to the answers."""

# 1. Make a variable called distance that holds 24. Print "Driving 24 inches".
# 2. Use a for loop to print "side 1" to "side 4", like a robot driving a square.
# 3. Write turns_needed(distance, wheel_diameter). One turn covers pi * diameter.
# 4. Write should_stop(reading, limit). It returns True when a sensor reads the limit or closer.
# 5. Write follow(path). path is a list like [("drive", 10), ("turn", 90)].
#    Return the total distance driven, ignoring turns.













# ANSWERS
import math

def drive_message(distance):
    return "Driving " + str(distance) + " inches"

def square_sides():
    sides = []
    for i in range(1, 5):
        sides.append("side " + str(i))
    return sides

def turns_needed(distance, wheel_diameter):
    return distance / (math.pi * wheel_diameter)

def should_stop(reading, limit):
    return reading <= limit

def follow(path):
    total = 0
    for move, amount in path:
        if move == "drive":
            total = total + amount
    return total

if __name__ == "__main__":
    print(drive_message(24))
    print(square_sides())
    print(round(turns_needed(24, 4), 2), "turns")
    print(should_stop(5, 6))
    print(follow([("drive", 10), ("turn", 90), ("drive", 5)]))

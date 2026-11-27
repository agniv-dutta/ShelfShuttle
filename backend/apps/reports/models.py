from django.db import models


class OccupancySnapshot(models.Model):
    class Source(models.TextChoices):
        SEED = "SEED", "Seed"
        JOB = "JOB", "Scheduled job"

    date = models.DateField(unique=True)
    occupied = models.PositiveSmallIntegerField()
    free = models.PositiveSmallIntegerField()
    total_storage = models.PositiveSmallIntegerField(default=24)
    source = models.CharField(max_length=8, choices=Source.choices)

    class Meta:
        ordering = ("date",)
        constraints = [
            models.CheckConstraint(
                condition=models.Q(occupied__lte=24) & models.Q(free__lte=24) &
                models.Q(occupied__gte=0) & models.Q(free__gte=0),
                name="snapshot_capacity_bounds",
            ),
        ]

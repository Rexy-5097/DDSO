ifneq ($(KERNELRELEASE),)

obj-m += ddso.o
ccflags-y := -I$(src) -I$(srctree)/block

else

KDIR ?= /lib/modules/$(shell uname -r)/build
PWD := $(CURDIR)

all:
	$(MAKE) -C $(KDIR) M=$(PWD) modules

clean:
	$(MAKE) -C $(KDIR) M=$(PWD) clean

endif
